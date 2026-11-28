"""Targeted coordination tests, not AI selection tests."""
import sqlite3
c=sqlite3.connect(':memory:')
c.executescript('''
CREATE TABLE employees(id int, dept text, salary int, active int);
INSERT INTO employees VALUES (1,'A',10,1),(2,'A',20,1),(3,'A',90,0),(4,'B',40,1),(5,'B',40,1),(6,'B',10,1);
CREATE TABLE customers(id int); INSERT INTO customers VALUES(1),(2),(3);
CREATE TABLE orders(id int, customer int, yr int, amount int); INSERT INTO orders VALUES(10,1,2025,20),(11,1,2024,20),(12,2,2024,NULL),(13,NULL,2025,5);
CREATE TABLE items(oid int, id int); INSERT INTO items VALUES(10,1),(10,2);
CREATE TABLE payments(oid int, amount int); INSERT INTO payments VALUES(10,50),(10,50);
CREATE TABLE months(m int, amount int); INSERT INTO months VALUES(1,10),(3,30);
CREATE TABLE wide(id int, jan int, feb int); INSERT INTO wide VALUES(1,10,NULL),(2,20,20);
''')
tests=[]
def t(name,sql,expected): tests.append((name,sql,expected))
t('H01 window full population then filter','WITH x AS (SELECT *,avg(salary) OVER () a FROM employees) SELECT id FROM x WHERE active=1 AND salary>a ORDER BY id',[(4,),(5,)])
t('H01 scalar independent','SELECT id FROM employees WHERE active=1 AND salary>(SELECT avg(salary) FROM employees) ORDER BY id',[(4,),(5,)])
t('H01 early filter counterexample','SELECT avg(salary) FROM employees WHERE active=1',[(24.0,)])
t('H02 anti membership NULL','SELECT id FROM customers c WHERE NOT EXISTS(SELECT 1 FROM orders o WHERE o.customer=c.id) ORDER BY id',[(3,)])
t('H02 NOT IN counterexample','SELECT id FROM customers WHERE id NOT IN (SELECT customer FROM orders)',[])
t('H02 EXISTS preserves rows','SELECT id FROM customers c WHERE EXISTS(SELECT 1 FROM orders o WHERE o.customer=c.id) ORDER BY id',[(1,),(2,)])
t('H03 preaggregate','WITH i AS (SELECT oid,count(*) n FROM items GROUP BY oid),p AS (SELECT oid,sum(amount) s FROM payments GROUP BY oid) SELECT n,s FROM i JOIN p USING(oid)',[(2,100)])
t('H03 fanout counterexample','SELECT count(i.id),sum(p.amount) FROM items i JOIN payments p USING(oid)',[(4,200)])
t('H03 sum distinct counterexample','SELECT sum(DISTINCT amount) FROM payments',[(50,)])
t('H04 preserve base ON','SELECT c.id,count(o.id) FROM customers c LEFT JOIN orders o ON o.customer=c.id AND o.yr=2025 GROUP BY c.id ORDER BY c.id',[(1,1),(2,0),(3,0)])
t('H04 WHERE counterexample','SELECT c.id FROM customers c LEFT JOIN orders o ON o.customer=c.id WHERE o.yr=2025 ORDER BY c.id',[(1,)])
t('H05 rank ties','WITH x AS(SELECT id,rank() OVER(PARTITION BY dept ORDER BY salary DESC) r FROM employees) SELECT id FROM x WHERE r=1 ORDER BY id',[(3,),(4,),(5,)])
t('H05 dense levels vs rank','WITH x AS(SELECT id,rank() OVER(PARTITION BY dept ORDER BY salary DESC) r,dense_rank() OVER(PARTITION BY dept ORDER BY salary DESC) d FROM employees) SELECT id,r,d FROM x WHERE id=6',[(6,3,2)])
t('H05 exact representative','WITH x AS(SELECT id,row_number() OVER(PARTITION BY dept ORDER BY salary DESC,id) r FROM employees) SELECT id FROM x WHERE r=1 ORDER BY id',[(3,),(4,)])
t('H06 multiplicity projection','SELECT amount FROM orders WHERE customer=1 ORDER BY id',[(20,),(20,)])
t('H06 distinct counterexample','SELECT DISTINCT amount FROM orders WHERE customer=1',[(20,)])
t('H07 empty vs unknown','SELECT c.id,count(o.id),count(o.amount),sum(o.amount) FROM customers c LEFT JOIN orders o ON o.customer=c.id GROUP BY c.id ORDER BY c.id',[(1,2,2,40),(2,1,0,None),(3,0,0,None)])
t('H08 one block grouped window','SELECT dept,sum(salary),sum(sum(salary)) OVER () FROM employees GROUP BY dept ORDER BY dept', [('A',120,210),('B',90,210)])
t('H08 separate aggregate levels','WITH n AS(SELECT customer,count(*) n FROM orders WHERE customer IS NOT NULL GROUP BY customer) SELECT avg(n) FROM n',[(1.5,)])
t('H09 previous observed not prior month','SELECT m,lag(amount) OVER(ORDER BY m) FROM months ORDER BY m',[(1,None),(3,10)])
t('H09 exact prior month','SELECT a.m,b.amount FROM months a LEFT JOIN months b ON b.m=a.m-1 ORDER BY a.m',[(1,None),(3,None)])
t('H10 conditional pivot','SELECT customer,sum(CASE WHEN yr=2025 THEN amount END),sum(CASE WHEN yr=2024 THEN amount END) FROM orders WHERE customer IS NOT NULL GROUP BY customer ORDER BY customer',[(1,20,20),(2,None,None)])
t('H10 unpivot preserves NULL','SELECT id,mon,amount FROM (SELECT id,1 mon,jan amount FROM wide UNION ALL SELECT id,2,feb FROM wide) ORDER BY id,mon',[(1,1,10),(1,2,None),(2,1,20),(2,2,20)])
t('H11 count case/filter equivalence','SELECT count(CASE WHEN yr=2025 THEN 1 END),count(*) FILTER(WHERE yr=2025),count(*) FROM orders',[(2,2,4)])
t('H11 empty count vs sum','SELECT count(CASE WHEN yr=2025 THEN 1 END),sum(CASE WHEN yr=2025 THEN 1 ELSE 0 END) FROM orders WHERE 0',[(0,None)])
failed=0
print('SQLite',sqlite3.sqlite_version)
for name,sql,want in tests:
    got=c.execute(sql).fetchall(); ok=got==want; failed+=not ok
    print(('PASS' if ok else 'FAIL'),name,repr(got),'' if ok else 'expected '+repr(want))
print(f'{len(tests)-failed}/{len(tests)} passed'); assert not failed
