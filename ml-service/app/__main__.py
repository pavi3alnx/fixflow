import os

import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host=os.getenv("ML_HOST", "127.0.0.1"), port=int(os.getenv("ML_PORT", "8090")), limit_concurrency=16, timeout_keep_alive=5, access_log=False)
