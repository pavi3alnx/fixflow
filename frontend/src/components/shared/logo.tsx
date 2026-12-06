import { Link } from 'react-router-dom';
import logo from '../../assets/logo.svg';
export function Logo({
  subtitle = 'Report. Resolve. Improve.',
}: {
  subtitle?: string;
}) {
  return (
    <Link to="/" className="logo" aria-label="FixFlow home">
      <span className="logo-mark">
        <img src={logo} width="24" height="24" alt="" />
      </span>
      <span>
        <strong>FixFlow</strong>
        <small>{subtitle}</small>
      </span>
    </Link>
  );
}
