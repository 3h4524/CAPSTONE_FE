import fcntl, json, sys

USAGE = "usage: add-keys.py <fragment.en.json> <fragment.vi.json>  (each file: {\"<section>\": {...}} merged into common)"
ROOT = "/home/nhat/fpt/CAPSTONE_FE/src/i18n/locales"

def merge(target, source, path):
    for key, value in source.items():
        where = f"{path}.{key}"
        if isinstance(value, dict):
            node = target.setdefault(key, {})
            if not isinstance(node, dict):
                raise SystemExit(f"conflict at {where}: existing value is not an object")
            merge(node, value, where)
        elif key in target and target[key] != value:
            raise SystemExit(f"conflict at {where}: {target[key]!r} != {value!r} (pick a new key)")
        else:
            target[key] = value

def keys(d, prefix=""):
    for k, v in d.items():
        if isinstance(v, dict):
            yield from keys(v, f"{prefix}{k}.")
        else:
            yield f"{prefix}{k}"

if len(sys.argv) != 3:
    raise SystemExit(USAGE)
en_fragment = json.load(open(sys.argv[1], encoding="utf-8"))
vi_fragment = json.load(open(sys.argv[2], encoding="utf-8"))
missing = sorted(set(keys(en_fragment)) ^ set(keys(vi_fragment)))
if missing:
    raise SystemExit(f"en/vi fragments differ in keys: {missing[:20]}")
with open("/home/nhat/fpt/plans/app-i18n/.lock", "w") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    for locale, fragment in (("en", en_fragment), ("vi", vi_fragment)):
        path = f"{ROOT}/{locale}.json"
        data = json.load(open(path, encoding="utf-8"))
        merge(data["common"], fragment, "common")
        with open(path, "w", encoding="utf-8") as out:
            out.write(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
print(f"merged {len(list(keys(en_fragment)))} keys")
