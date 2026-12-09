package com.fixflow.backend.analytics;

import static com.fixflow.backend.analytics.AnalyticsContracts.*;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class AnalyticsRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public AnalyticsRepository(NamedParameterJdbcTemplate jdbc){this.jdbc=jdbc;}
    public record Population(String role,long actor,LocalDate from,LocalDate to,Long buildingId,Long categoryId) {
        MapSqlParameterSource params(){return new MapSqlParameterSource().addValue("actor",actor)
            .addValue("from",Timestamp.from(from.atStartOfDay(ZoneOffset.UTC).toInstant()))
            .addValue("until",Timestamp.from(to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant()))
            .addValue("building",buildingId).addValue("category",categoryId);}
        String references(){return (buildingId==null?"":" AND r.building_id=:building")+(categoryId==null?"":" AND r.category_id=:category");}
        String ownership(){return role.equals("REPORTER")?" AND r.reporter_id=:actor":"";}
        String current(){return " WHERE true"+ownership()+references()+(role.equals("TECHNICIAN")?
            " AND EXISTS(select 1 from assignments own where own.request_id=r.id AND own.technician_id=:actor AND own.ended_at IS NULL)":
            " AND r.created_at>=:from AND r.created_at<:until");}
        String creation(){return " WHERE r.created_at>=:from AND r.created_at<:until"+ownership()+references()+(role.equals("TECHNICIAN")?
            " AND EXISTS(select 1 from assignments own where own.request_id=r.id AND own.technician_id=:actor AND own.ended_at IS NULL)":"");}
        String episodes(){return " WHERE "+VALID_EPISODE+" AND a.resolved_at>=:from AND a.resolved_at<:until"+ownership()+references()+(role.equals("TECHNICIAN")?" AND a.technician_id=:actor":"");}
    }
    private static final String VALID_EPISODE="a.end_reason='RESOLVED' AND a.resolved_at IS NOT NULL AND a.ended_at IS NOT NULL AND a.resolved_at>=a.assigned_at AND a.ended_at>=a.resolved_at";
    private static final String OUTSTANDING="r.status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS','ON_HOLD','REOPENED')";
    public boolean referenceExists(String kind,long id){
        String table=switch(kind){case "building"->"buildings";case "category"->"categories";default->throw new IllegalArgumentException();};
        return jdbc.queryForObject("select count(*) from "+table+" where id=:id",Map.of("id",id),Long.class)==1;
    }
    public List<Count> statusCounts(Population p){return jdbc.query("select r.status,count(*) total from maintenance_requests r"+p.current()+" GROUP BY r.status",p.params(),(rs,n)->new Count(rs.getString(1),rs.getLong(2)));}
    public long[] attention(Population p){return jdbc.queryForObject("select count(*) filter(where "+OUTSTANDING+" AND r.priority='URGENT'),count(*) filter(where EXISTS(select 1 from assignments a where a.request_id=r.id AND a.ended_at IS NULL AND a.accepted_at IS NULL)) from maintenance_requests r"+p.current(),p.params(),(rs,n)->new long[]{rs.getLong(1),rs.getLong(2)});}
    public List<Group> distribution(Population p,String dimension){
        String table,column;
        switch(dimension){case "category"->{table="categories";column="category_id";}case "building"->{table="buildings";column="building_id";}default->throw new IllegalArgumentException();}
        return jdbc.query("""
            WITH groups AS (select c.id,c.code,c.name,count(*) total from maintenance_requests r join %s c on c.id=r.%s
            %s GROUP BY c.id,c.code,c.name), ranked AS (select *,row_number() over(order by total desc,id) position from groups)
            select case when position<=20 then id else null end id,
              case when position<=20 then code else '__REMAINDER__' end code,
              case when position<=20 then name else 'Other groups (combined)' end name,sum(total) total
            from ranked group by 1,2,3 order by total desc,id nulls last
            """.formatted(table,column,p.current()),p.params(),(rs,n)->new Group(rs.getObject("id",Long.class),rs.getString("code"),rs.getString("name"),rs.getLong("total")));
    }
    public Means resolutions(Population p){
        var means=jdbc.queryForObject("select count(*),avg(extract(epoch from(a.resolved_at-a.started_at))) filter(where a.started_at IS NOT NULL AND a.started_at>=a.assigned_at AND a.resolved_at>=a.started_at),count(*) filter(where a.started_at IS NOT NULL AND a.started_at>=a.assigned_at AND a.resolved_at>=a.started_at) from assignments a join maintenance_requests r on r.id=a.request_id"+p.episodes(),p.params(),(rs,n)->new Means(rs.getLong(1),rs.getBigDecimal(2),rs.getLong(3),null,0));
        if(p.role().equals("TECHNICIAN"))return means;
        return jdbc.queryForObject("select avg(extract(epoch from(first.resolved_at-r.created_at))),count(*) from maintenance_requests r join (select a.request_id,min(a.resolved_at) resolved_at from assignments a WHERE "+VALID_EPISODE+" group by a.request_id) first on first.request_id=r.id WHERE first.resolved_at>=:from AND first.resolved_at<:until AND first.resolved_at>=r.created_at"+p.ownership()+p.references(),p.params(),(rs,n)->new Means(means.completedRepairs(),means.repairSeconds(),means.repairSamples(),rs.getBigDecimal(1),rs.getLong(2)));
    }
    public List<Day> trends(Population p){
        Map<LocalDate,long[]> days=new LinkedHashMap<>();p.from().datesUntil(p.to().plusDays(1)).forEach(day->days.put(day,new long[2]));
        jdbc.query("select (r.created_at AT TIME ZONE 'UTC')::date AS bucket_date,count(*) total from maintenance_requests r"+p.creation()+" group by 1",p.params(),(org.springframework.jdbc.core.RowCallbackHandler) rs->days.get(rs.getDate(1).toLocalDate())[0]=rs.getLong(2));
        jdbc.query("select (a.resolved_at AT TIME ZONE 'UTC')::date AS bucket_date,count(*) total from assignments a join maintenance_requests r on r.id=a.request_id"+p.episodes()+" group by 1",p.params(),(org.springframework.jdbc.core.RowCallbackHandler) rs->days.get(rs.getDate(1).toLocalDate())[1]=rs.getLong(2));
        return days.entrySet().stream().map(e->new Day(e.getKey(),e.getValue()[0],e.getValue()[1])).toList();
    }
    public List<Workload> workload(Population p){
        if(!p.role().equals("ADMIN"))return List.of();
        return jdbc.query("""
            select u.id,u.full_name,count(*) filter(where r.status='ASSIGNED') assigned,
              count(*) filter(where r.status='IN_PROGRESS') progress,count(*) filter(where r.status='ON_HOLD') held,
              count(*) filter(where a.accepted_at IS NULL) pending,count(*) total,count(*) over() technicians
            from assignments a join maintenance_requests r on r.id=a.request_id join users u on u.id=a.technician_id
            WHERE a.ended_at IS NULL %s GROUP BY u.id,u.full_name ORDER BY total desc,u.id LIMIT 20
            """.formatted(p.references()),p.params(),(rs,n)->new Workload(rs.getLong("id"),rs.getString("full_name"),rs.getLong("assigned"),rs.getLong("progress"),rs.getLong("held"),rs.getLong("pending"),rs.getLong("total"),rs.getLong("technicians")));
    }
}
