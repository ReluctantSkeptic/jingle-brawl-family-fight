"""Point people.json portrait/style/hair refs at kit/ (in the repo), not scratch _pipeline_chibi_runs folders.
usage (from polish/forge): py people_paths.py
"""
import json
from pathlib import Path
p = Path("pipeline_chibi/people.json")
raw = p.read_bytes(); crlf = b"\r\n" in raw
d = json.loads(raw.decode("utf-8"))
E = {
  "phoebe": {
    "portrait": "polish/forge/pipeline_chibi/kit/portraits/phoebe.png",
    "hair_ref": "polish/forge/pipeline_chibi/kit/portraits/phoebe_hair.png",
    "style_ref": "polish/forge/pipeline_chibi/kit/style_em.png",
  },
  "grandma_st": {
    "portrait": "polish/forge/pipeline_chibi/kit/portraits/grandma_st.png",
    "style_ref": "polish/forge/pipeline_chibi/kit/style_grandma_kb.png",
  },
  "esty": {
    "portrait": "polish/forge/pipeline_chibi/kit/portraits/esty.png",
    "style_ref": "polish/forge/pipeline_chibi/kit/style_esty.png",
  },
  "gracy": {
    "portrait": "polish/forge/pipeline_chibi/kit/portraits/gracy.png",
    "style_ref": "polish/forge/pipeline_chibi/kit/style_gracy.png",
  },
}
for i, upd in E.items():
    d[i].update(upd)
s = json.dumps(d, indent=1, ensure_ascii=False) + "\n"
if crlf: s = s.replace("\n", "\r\n")
p.write_bytes(s.encode("utf-8"))
print("ok", list(E))
for i, upd in E.items():
    print(i, upd)
