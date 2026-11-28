"""Compare quantified-comparison rewrites to a three-valued truth oracle.
SQLite tests portable rewrites, not native ANY/ALL syntax.
"""
import itertools
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE t(y INTEGER)")
domain = (None, 0, 1, 2)
n = 0
for x in domain:
    for size in range(4):
        for ys in itertools.product(domain, repeat=size):
            db.execute("DELETE FROM t")
            db.executemany("INSERT INTO t VALUES (?)", [(y,) for y in ys])
            vals = [None if x is None or y is None else x > y for y in ys]
            a = 1 if True in vals else None if None in vals else 0
            b = 0 if False in vals else None if None in vals else 1
            actual = db.execute("""
                SELECT
                  CASE WHEN EXISTS(SELECT 1 FROM t WHERE (? > y) IS TRUE)
                    THEN 1 WHEN EXISTS(SELECT 1 FROM t WHERE (? > y) IS NULL)
                    THEN NULL ELSE 0 END,
                  CASE WHEN EXISTS(SELECT 1 FROM t WHERE (? > y) IS FALSE)
                    THEN 0 WHEN EXISTS(SELECT 1 FROM t WHERE (? > y) IS NULL)
                    THEN NULL ELSE 1 END,
                  EXISTS(SELECT 1 FROM t WHERE (? > y) IS TRUE),
                  NOT EXISTS(SELECT 1 FROM t WHERE (? > y) IS NOT TRUE)
            """, (x,) * 6).fetchone()
            assert actual == (a, b, int(a == 1), int(b == 1)), (x, ys, vals, actual)
            n += 1
print(sqlite3.sqlite_version, "quantified rewrite test cases:", n,
      "PASS (each with 4 checks)")
