#!/usr/bin/env python3
"""Builds the clickable demo's catalogue snapshot from a LOCAL API running on sample data.
Usage: python3 scripts/demo-snapshot.py http://localhost:8080 "postgresql://...local..."
Never run against Replit Development or Production."""
import json, sys, subprocess, urllib.request, re
api, db = sys.argv[1], sys.argv[2]
get = lambda p: json.load(urllib.request.urlopen(api + p))
media = dict(l.split("|", 1) for l in subprocess.check_output(["psql", db, "-Atc", "select id,url from product_media"], text=True).split("\n") if l)
primary = dict(l.split("|", 1) for l in subprocess.check_output(["psql", db, "-Atc", "select product_id,url from product_media where \"primary\""], text=True).split("\n") if l)
def fix(o):
    if isinstance(o, dict): return {k: fix(v) for k, v in o.items()}
    if isinstance(o, list): return [fix(v) for v in o]
    if isinstance(o, str):
        m = re.fullmatch(r"/api/catalog-media/product/(\d+)", o)
        if m: return "." + primary.get(m.group(1), "")
        m = re.fullmatch(r"/api/catalog-media/(\d+)", o)
        if m: return "." + media.get(m.group(1), "")
        if o.startswith("/product-images/"): return "." + o
    return o
products = get("/api/products")
data = {
  "products": fix(products),
  "details": {str(p["id"]): fix(get(f"/api/products/{p['id']}")) for p in products},
  "categories": fix(get("/api/categories")),
  "filters": fix(get("/api/catalog-filters")),
  "offers": fix(get("/api/offers")),
  "warranty": fix(get("/api/warranty")),
  "maintenanceConfig": get("/api/maintenance-config"),
  "referral": get("/api/referral/program"),
}
files = sorted(set(re.findall(r'"\./(product-images/[^"]+)"', json.dumps(data))))
json.dump(data, open("artifacts/fmc-store/src/demo/data.json", "w"), ensure_ascii=False)
json.dump(files, open("artifacts/fmc-store/src/demo/files.json", "w"), indent=0)
print(len(products), "products,", len(files), "image files")
