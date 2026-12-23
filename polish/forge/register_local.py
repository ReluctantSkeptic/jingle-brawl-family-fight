import subprocess, sys, os, json
from concurrent.futures import ThreadPoolExecutor
S=r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills\video2dsprite\scripts\register_clip.py"
JOBS=[("alla_s","wave","t02","feet"),("grandma_st_v3","run","t01",""),("grandma_st_v3","fail","t01",""),("grandma_st_v3","hp","t01","feet"),("grandma_st_v3","hp","t02","feet"),("grandma_st_v3","hk","t01","feet")]
env=dict(os.environ,PYTHONUTF8="1")
def go(j):
    cid,row,t,lock=j; a=f"{cid}/set/actions/{row}"; out=f"{a}/takes/{t}/registered-local"
    if os.path.exists(out+"/registration.json"): return (j,"exists")
    args=[sys.executable,S,"apply","--job",f"{a}/job/registration_job.json","--frames",f"{a}/takes/{t}/keyed/frames-clean","--output-dir",out]
    if lock: args+=["--lock",lock]
    r=subprocess.run(args,capture_output=True,text=True,env=env)
    if r.returncode!=0:
        import shutil; shutil.rmtree(out,ignore_errors=True)
        r=subprocess.run(args+["--allow-edge-touch","--rest-frames","none"],capture_output=True,text=True,env=env)
    return (j,r.returncode,(r.stdout+r.stderr)[-400:])
with ThreadPoolExecutor(3) as ex:
    for res in ex.map(go,JOBS): print(res,flush=True)
