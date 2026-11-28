"""Reproducible F4 SQL semantic tests; standard-library SQLite only."""
import sqlite3, math
c=sqlite3.connect(':memory:')
c.executescript('''
CREATE TABLE employees(id INT PRIMARY KEY, dept TEXT, salary INT);
INSERT INTO employees VALUES(1,'A',10),(2,'A',10),(3,'A',40),(4,'B',20),(5,'B',NULL);
CREATE TABLE customers(id INT PRIMARY KEY, country TEXT);
INSERT INTO customers VALUES(1,'X'),(2,'X'),(3,'X'),(4,'Y');
CREATE TABLE orders(id INT PRIMARY KEY, customer INT, amount INT);
INSERT INTO orders VALUES(1,1,10),(2,1,20),(3,2,60),(4,4,100);
CREATE TABLE sales(id INT PRIMARY KEY, day INT, amount INT);
INSERT INTO sales VALUES(1,1,10),(2,1,20),(3,3,30),(4,4,40);
CREATE TABLE freq(val INT, n INT);
INSERT INTO freq VALUES(10,3),(20,1),(30,2);
''')
checks=[]
def test(name, sql, expected):
    got=c.execute(sql).fetchall()
    def eq(a,b):
        return (isinstance(a,(float,int)) and isinstance(b,(float,int)) and math.isclose(a,b,rel_tol=1e-9,abs_tol=1e-9)) or a==b
    assert len(got)==len(expected) and all(len(a)==len(b) and all(eq(x,y) for x,y in zip(a,b)) for a,b in zip(got,expected)), (name,got,expected)
    checks.append(name)
    print('PASS',name)
# P01
test('R01 row expression','SELECT id,salary*12 FROM employees ORDER BY id',[(1,120),(2,120),(3,480),(4,240),(5,None)])
test('R02 integer division counterexample','SELECT 1/2,1.0/2',[(0,.5)])
test('R02 zero denominator','SELECT 10.0/NULLIF(0,0)',[(None,)])
test('R03 conditional value','SELECT id,CASE WHEN salary>=20 THEN 1 ELSE 0 END FROM employees ORDER BY id',[(1,0),(2,0),(3,1),(4,1),(5,0)])
# P02
test('R04 grouped sum','SELECT dept,SUM(salary) FROM employees GROUP BY dept ORDER BY dept',[('A',60),('B',20)])
test('R05 count semantics','SELECT COUNT(*),COUNT(salary),COUNT(DISTINCT salary) FROM employees',[(5,4,3)])
test('R06 empty population','SELECT COUNT(*),SUM(salary),AVG(salary) FROM employees WHERE id<0',[(0,None,None)])
test('R06 null not zero','SELECT AVG(salary),AVG(COALESCE(salary,0)) FROM employees',[(20,16)])
test('R05 left join count','SELECT c.id,COUNT(*),COUNT(o.id) FROM customers c LEFT JOIN orders o ON c.id=o.customer GROUP BY c.id ORDER BY c.id',[(1,2,2),(2,1,1),(3,1,0),(4,1,1)])
test('R07 distinct sum not event count','SELECT SUM(salary),SUM(DISTINCT salary) FROM employees',[(80,70)])
test('R08 weighted mean','SELECT 1.0*SUM(val*n)/SUM(n),AVG(val) FROM freq',[(110/6,20)])
test('R08 weighted median','WITH r AS (SELECT val,SUM(n) OVER(ORDER BY val) hi,SUM(n) OVER() total,n FROM freq WHERE n>0), p AS (SELECT (MAX(total)+1)/2 lo,(MAX(total)+2)/2 hi FROM r) SELECT (MIN(CASE WHEN r.hi>=p.lo AND r.hi-r.n<p.lo THEN val END)+MIN(CASE WHEN r.hi>=p.hi AND r.hi-r.n<p.hi THEN val END))/2.0 FROM r CROSS JOIN p',[(15,)])
# P03
test('R09 contextual average','SELECT id,AVG(salary) OVER(PARTITION BY dept) FROM employees ORDER BY id',[(1,20),(2,20),(3,20),(4,20),(5,20)])
test('R09 whole partition no order','SELECT id,SUM(amount) OVER() FROM sales ORDER BY id',[(1,100),(2,100),(3,100),(4,100)])
test('R10 preserve context before filtering','WITH a AS (SELECT id,AVG(salary) OVER(PARTITION BY dept) v FROM employees) SELECT id,v FROM a WHERE id=3',[(3,20)])
test('R10 premature filter counterexample','SELECT id,AVG(salary) OVER(PARTITION BY dept) FROM employees WHERE id=3',[(3,40)])
test('R11 separate context','SELECT id,(SELECT AVG(salary) FROM employees) FROM employees WHERE dept=\'A\' ORDER BY id',[(1,20),(2,20),(3,20)])
# P04
test('R12 rank ties','SELECT id,RANK() OVER(ORDER BY salary DESC),DENSE_RANK() OVER(ORDER BY salary DESC),ROW_NUMBER() OVER(ORDER BY salary DESC,id) FROM employees WHERE salary IS NOT NULL ORDER BY id',[(1,3,3,3),(2,3,3,4),(3,1,1,1),(4,2,2,2)])
test('R13 lag next','SELECT id,LAG(amount) OVER(ORDER BY day,id),LEAD(amount) OVER(ORDER BY day,id) FROM sales ORDER BY id',[(1,None,20),(2,10,30),(3,20,40),(4,30,None)])
test('R13 record vs period','WITH d AS (SELECT day,SUM(amount) a FROM sales GROUP BY day) SELECT day,LAG(a) OVER(ORDER BY day),(SELECT p.a FROM d p WHERE p.day=d.day-1) FROM d ORDER BY day',[(1,None,None),(3,30,None),(4,30,30)])
test('R14 explicit rows cumulative','SELECT id,SUM(amount) OVER(ORDER BY day,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) FROM sales ORDER BY id',[(1,10),(2,30),(3,60),(4,100)])
test('R14 default peers counterexample','SELECT id,SUM(amount) OVER(ORDER BY day) FROM sales ORDER BY id',[(1,30),(2,30),(3,60),(4,100)])
test('R15 rolling observations','SELECT id,AVG(amount) OVER(ORDER BY day,id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) FROM sales ORDER BY id',[(1,10),(2,15),(3,25),(4,35)])
test('R15 rolling days','WITH d AS (SELECT day,SUM(amount) a FROM sales GROUP BY day) SELECT day,SUM(a) OVER(ORDER BY day RANGE BETWEEN 1 PRECEDING AND CURRENT ROW) FROM d ORDER BY day',[(1,30),(3,30),(4,70)])
test('R16 last_value frame','SELECT id,LAST_VALUE(amount) OVER(ORDER BY day,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) FROM sales ORDER BY id',[(1,40),(2,40),(3,40),(4,40)])
test('R16 last_value default counterexample','SELECT id,LAST_VALUE(amount) OVER(ORDER BY day,id) FROM sales ORDER BY id',[(1,10),(2,20),(3,30),(4,40)])
# P05
test('R17 intermediate grain all customers','WITH x AS (SELECT c.id,c.country,COUNT(o.id) n FROM customers c LEFT JOIN orders o ON c.id=o.customer GROUP BY c.id,c.country) SELECT country,AVG(n) FROM x GROUP BY country ORDER BY country',[('X',1),('Y',1)])
test('R17 different population counterexample','WITH x AS (SELECT c.id,c.country,COUNT(o.id) n FROM customers c JOIN orders o ON c.id=o.customer GROUP BY c.id,c.country) SELECT country,AVG(n) FROM x GROUP BY country ORDER BY country',[('X',1.5),('Y',1)])
test('R18 average group sums','WITH x AS (SELECT dept,SUM(salary) s FROM employees GROUP BY dept) SELECT AVG(s) FROM x',[(40,)])
test('R18 aggregate then window','SELECT dept,SUM(salary),SUM(SUM(salary)) OVER() FROM employees GROUP BY dept ORDER BY dept',[('A',60,80),('B',20,80)])
# P06
test('R19 share of total','SELECT dept,1.0*SUM(salary)/NULLIF(SUM(SUM(salary)) OVER(),0) FROM employees GROUP BY dept ORDER BY dept',[('A',.75),('B',.25)])
test('R20 ratio of sums','SELECT 1.0*SUM(amount)/COUNT(*) FROM orders',[(47.5,)])
test('R20 unweighted group average counterexample','WITH x AS (SELECT customer,AVG(amount) a FROM orders GROUP BY customer) SELECT AVG(a) FROM x',[(175/3,)])
test('R21 denominator population','SELECT dept,1.0*SUM(salary)/(SELECT SUM(salary) FROM employees) FROM employees WHERE dept=\'A\' GROUP BY dept',[('A',.75)])
test('R21 filtered denominator counterexample','SELECT dept,1.0*SUM(salary)/SUM(SUM(salary)) OVER() FROM employees WHERE dept=\'A\' GROUP BY dept',[('A',1)])
test('R22 conditional count','SELECT COUNT(*),COUNT(CASE WHEN amount>=60 THEN id END),COUNT(CASE WHEN amount>=60 THEN 1 ELSE 0 END) FROM orders',[(4,2,4)])
print(f'{len(checks)}/{len(checks)} checks PASS; SQLite {sqlite3.sqlite_version}')
