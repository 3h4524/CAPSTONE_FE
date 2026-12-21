import json, re, subprocess, sys
root = "/home/nhat/fpt/CAPSTONE_FE"
files = subprocess.run(["git", "-C", root, "status", "--porcelain"], capture_output=True, text=True).stdout.split("\n")
files = [l[3:] for l in files if l.strip() and l[3:].endswith((".ts", ".tsx"))]
def flat(d, p=""):
    for k, v in d.items():
        if isinstance(v, dict): yield from flat(v, f"{p}{k}.")
        else: yield f"{p}{k}"
locales = {l: set(flat(json.load(open(f"{root}/src/i18n/locales/{l}.json"))["common"])) for l in ("en", "vi")}
pattern = re.compile(r"""\bt\(\s*["']([A-Za-z0-9_.]+)["']""")
missing = {}
for f in files:
    try: text = open(f"{root}/{f}", encoding="utf-8").read()
    except FileNotFoundError: continue
    for key in set(pattern.findall(text)):
        for loc, keys in locales.items():
            if key not in keys and not any(k.startswith(key + "_") for k in keys):
                missing.setdefault(f, set()).add(f"{key} ({loc})")
for f, ks in sorted(missing.items()):
    print(f, len(ks), sorted(ks)[:6])
print("files with missing keys:", len(missing))
