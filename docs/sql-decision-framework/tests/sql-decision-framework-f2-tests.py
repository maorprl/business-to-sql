"""F2 SQL semantic checks. Python standard library; no external DB."""
import sqlite3
from collections import Counter
c = sqlite3.connect(':memory:')
c.executescript('''
CREATE TABLE employees(id INTEGER PRIMARY KEY, dept TEXT, salary INTEGER);
INSERT INTO employees VALUES (1,'Sales',10000),(2,'Sales',10000),(3,'Sales',16000),(4,'Finance',14000),(5,'Finance',18000);
CREATE TABLE orders(id INTEGER PRIMARY KEY, customer INTEGER, day INTEGER, amount INTEGER);
INSERT INTO orders VALUES (10,1,1,50),(11,1,2,70),(12,1,2,80),(13,2,1,50),(14,2,3,20);
CREATE TABLE items(id INTEGER PRIMARY KEY, oid INTEGER, amount INTEGER);
INSERT INTO items VALUES (1,10,20),(2,10,30),(3,11,70),(4,12,80),(5,13,50),(6,14,20);
CREATE TABLE payments(id INTEGER PRIMARY KEY, oid INTEGER, amount INTEGER);
INSERT INTO payments VALUES(1,10,10),(2,10,40),(3,11,70),(4,12,80),(5,13,50),(6,14,20);
CREATE TABLE imports(k INTEGER, val TEXT, stamp INTEGER, rid INTEGER);
INSERT INTO imports VALUES (1,'A',1,1),(1,'A',1,2),(1,'B',2,3),(2,'C',1,4),(NULL,'U',1,5),(NULL,'V',2,6);
CREATE TABLE daily(day INTEGER, month INTEGER, amount INTEGER);
INSERT INTO daily VALUES (1,1,10),(2,1,20),(3,2,90);
CREATE TABLE budget(month INTEGER PRIMARY KEY, amount INTEGER);
INSERT INTO budget VALUES(1,100),(2,200);
CREATE TABLE freq(k INTEGER, n INTEGER);
INSERT INTO freq VALUES(10,2),(20,3);
''')
tests=[]
def check(id,desc,sql,expected):
    try:
        actual=c.execute(sql).fetchall(); ok=Counter(actual)==Counter(expected)
    except Exception as e:
        actual=str(e); ok=False
    tests.append((id,desc,ok,actual,expected,sql))
check('T01','P01 projection preserves equal occurrences','SELECT salary FROM employees WHERE dept=\'Sales\'',[(10000,),(10000,),(16000,)])
check('T02','P01 row calculation','SELECT id,salary*12 FROM employees',[(1,120000),(2,120000),(3,192000),(4,168000),(5,216000)])
check('T03','P01 window keeps employee grain','SELECT id,AVG(salary) OVER(PARTITION BY dept) FROM employees',[(1,12000),(2,12000),(3,12000),(4,16000),(5,16000)])
check('T04','P01 grouped join equivalent','WITH g AS (SELECT dept,AVG(salary) a FROM employees GROUP BY dept) SELECT e.id,g.a FROM employees e JOIN g ON e.dept=g.dept',[(1,12000),(2,12000),(3,12000),(4,16000),(5,16000)])
check('T05','P02 DISTINCT department','SELECT DISTINCT dept FROM employees', [('Sales',),('Finance',)])
check('T06','P02 GROUP BY equivalent for keys only','SELECT dept FROM employees GROUP BY dept',[('Sales',),('Finance',)])
check('T07','P02 DISTINCT all columns not distinct business key','SELECT DISTINCT k,val FROM imports',[(1,'A'),(1,'B'),(2,'C'),(None,'U'),(None,'V')])
check('T08','P02 DISTINCT NULL values collapse','SELECT DISTINCT k FROM imports',[(1,),(2,),(None,)])
check('T09','P03 group summary','SELECT dept,SUM(salary) FROM employees GROUP BY dept',[('Sales',36000),('Finance',32000)])
check('T10','P03 scalar summary','SELECT SUM(salary) FROM employees',[(68000,)])
check('T11','P03 empty scalar result','SELECT COUNT(*),SUM(salary) FROM employees WHERE 0',[(0,None)])
check('T12','P03 empty grouped result','SELECT dept,COUNT(*) FROM employees WHERE 0 GROUP BY dept',[])
check('T13','P03 count distinct metric not row removal','SELECT dept,COUNT(*),COUNT(DISTINCT salary) FROM employees GROUP BY dept',[('Sales',3,2),('Finance',2,2)])
check('T14','unsafe SUM DISTINCT equal legitimate values','SELECT SUM(DISTINCT salary) FROM employees WHERE dept=\'Sales\'',[(26000,)])
check('T15','P04 representative total tie breaker','WITH r AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY customer ORDER BY day DESC,id DESC) rn FROM orders) SELECT customer,id,amount FROM r WHERE rn=1',[(1,12,80),(2,14,20)])
check('T16','P04 keep ties changes grain','WITH r AS (SELECT *,RANK() OVER(PARTITION BY customer ORDER BY day DESC) rn FROM orders) SELECT customer,id FROM r WHERE rn=1',[(1,11),(1,12),(2,14)])
check('T17','P04 max join may return ties','WITH g AS (SELECT customer,MAX(day) d FROM orders GROUP BY customer) SELECT o.customer,o.id FROM orders o JOIN g ON o.customer=g.customer AND o.day=g.d',[(1,11),(1,12),(2,14)])
check('T18','P04 NOT EXISTS with strict total order equivalent','SELECT o.customer,o.id FROM orders o WHERE NOT EXISTS(SELECT 1 FROM orders b WHERE b.customer=o.customer AND (b.day>o.day OR (b.day=o.day AND b.id>o.id)))',[(1,12),(2,14)])
check('T19','P04 separate MAX fields do not identify a record','SELECT customer,MAX(day),MAX(amount) FROM orders GROUP BY customer',[(1,2,80),(2,3,50)])
check('T20','P05 detail expansion','SELECT o.id,i.id FROM orders o JOIN items i ON o.id=i.oid',[(10,1),(10,2),(11,3),(12,4),(13,5),(14,6)])
check('T21','P05 repeated coarse amounts not additive','SELECT SUM(o.amount) FROM orders o JOIN items i ON o.id=i.oid',[(320,)])
check('T22','P05 actual detail amount additive','SELECT SUM(i.amount) FROM orders o JOIN items i ON o.id=i.oid',[(270,)])
check('T23','D10 direct fanout wrong','SELECT SUM(i.amount),SUM(p.amount) FROM items i JOIN payments p ON i.oid=p.oid WHERE i.oid=10',[(100,100)])
check('T24','D10 aggregate both independently','WITH i AS (SELECT oid,SUM(amount) a FROM items GROUP BY oid),p AS (SELECT oid,SUM(amount) b FROM payments GROUP BY oid) SELECT i.oid,i.a,p.b FROM i JOIN p ON i.oid=p.oid',[(10,50,50),(11,70,70),(12,80,80),(13,50,50),(14,20,20)])
check('T25','D10 align daily to monthly','WITH d AS (SELECT month,SUM(amount) a FROM daily GROUP BY month) SELECT b.month,d.a,b.amount FROM budget b JOIN d ON b.month=d.month',[(1,30,100),(2,90,200)])
check('T26','D10 coarse budget broadcast not additive','SELECT SUM(b.amount) FROM daily d JOIN budget b ON d.month=b.month',[(400,)])
check('T27','D10 monthly budget conserved before expansion','SELECT SUM(amount) FROM budget',[(300,)])
check('T28','D10 weighted frequency','SELECT SUM(k*n)*1.0/SUM(n) FROM freq',[(16.0,)])
check('T29','D10 unweighted frequency average wrong','SELECT AVG(k) FROM freq',[(15.0,)])
check('T30','P03 multi-grain report with explicit level','SELECT dept,\'dept\',SUM(salary) FROM employees GROUP BY dept UNION ALL SELECT NULL,\'total\',SUM(salary) FROM employees',[('Sales','dept',36000),('Finance','dept',32000),(None,'total',68000)])
check('T31','P02 projection of equal amounts loses genuine order occurrences','SELECT DISTINCT amount FROM orders',[(50,),(70,),(80,),(20,)])
check('T32','P01 filtering changes count, not grain','SELECT id FROM orders WHERE amount>=70',[(11,),(12,)])
if __name__=='__main__':
    print('SQLite',sqlite3.sqlite_version)
    for id,desc,ok,actual,expected,sql in tests:
        print(f'{id} {"PASS" if ok else "FAIL"}: {desc} — {actual}')
    print(f'{sum(t[2] for t in tests)}/{len(tests)} PASS')
    assert all(t[2] for t in tests)
