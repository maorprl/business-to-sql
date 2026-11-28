"""Stage 4 audit: two equivalent SQL plan pairs on controlled SQLite fixtures."""
import sqlite3

c = sqlite3.connect(":memory:")
c.executescript("""
CREATE TABLE customers(id INTEGER PRIMARY KEY,country TEXT NOT NULL);
INSERT INTO customers VALUES(1,'IL'),(2,'IL'),(3,'US'),(4,'US'),(5,'DE');
CREATE TABLE orders(id INTEGER PRIMARY KEY,customer_id INT);
INSERT INTO orders VALUES(10,1),(11,1),(12,1),(13,3),(14,NULL),(15,99);
CREATE TABLE employees(id INTEGER PRIMARY KEY,dept TEXT NOT NULL,salary INT);
INSERT INTO employees VALUES(1,'A',100),(2,'A',NULL),(3,'B',150),(4,'B',50),(5,'C',0);
""")
queries = {
    "Q151 two-level": """WITH counts AS (
        SELECT c.id,c.country,COUNT(o.id) n FROM customers c
        LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.id,c.country
    ) SELECT country,AVG(n) FROM counts GROUP BY country ORDER BY country""",
    "Q151 ratio": """SELECT c.country,1.0*COUNT(o.id)/COUNT(DISTINCT c.id)
    FROM customers c LEFT JOIN orders o ON o.customer_id=c.id
    GROUP BY c.country ORDER BY c.country""",
    "Q101 window": """WITH shares AS (
        SELECT dept,1.0*SUM(salary)/NULLIF(SUM(SUM(salary)) OVER(),0) share
        FROM employees GROUP BY dept
    ) SELECT dept,share FROM shares WHERE dept='A'""",
    "Q101 scalar": """SELECT dept,1.0*SUM(salary)/NULLIF(
        (SELECT SUM(salary) FROM employees),0) share
        FROM employees WHERE dept='A' GROUP BY dept""",
}
results = {key: c.execute(sql).fetchall() for key,sql in queries.items()}
for key, result in results.items():
    print(key, result)
assert results["Q151 two-level"] == results["Q151 ratio"] == [
    ("DE",0.0),("IL",1.5),("US",0.5)
]
assert results["Q101 window"] == results["Q101 scalar"] == [("A",1/3)]
print("2/2 equivalence assertions passed; SQLite", sqlite3.sqlite_version)
