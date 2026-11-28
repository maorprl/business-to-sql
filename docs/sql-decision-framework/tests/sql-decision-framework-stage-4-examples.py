import sqlite3

# Illustrative end-to-end examples, not an independent validation sample.
SETUP = '''
CREATE TABLE customers(id INTEGER PRIMARY KEY, country TEXT NOT NULL);
INSERT INTO customers VALUES (1,'IL'),(2,'IL'),(3,'US'),(4,'US');
CREATE TABLE orders(id INTEGER PRIMARY KEY, customer_id INTEGER, status TEXT NOT NULL);
INSERT INTO orders VALUES (10,1,'paid'),(11,1,'open'),(12,3,'paid'),(13,NULL,'open'),(14,1,'paid');
CREATE TABLE items(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL);
INSERT INTO items VALUES (1,10),(2,10),(3,11);
CREATE TABLE payments(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, amount INTEGER NOT NULL);
INSERT INTO payments VALUES (1,10,50),(2,10,50),(3,12,25);
CREATE TABLE employees(id INTEGER PRIMARY KEY, department TEXT NOT NULL, salary INTEGER NOT NULL, active INTEGER NOT NULL);
INSERT INTO employees VALUES (1,'Sales',10,1),(2,'Sales',20,1),(3,'Sales',90,0),(4,'Finance',30,1),(5,'Finance',10,1);
CREATE TABLE sales(id INTEGER PRIMARY KEY, product TEXT NOT NULL, month TEXT NOT NULL, amount INTEGER NOT NULL);
INSERT INTO sales VALUES (1,'A','Jan',100),(2,'A','Jan',100),(3,'A','Feb',150),(4,'B','Jan',200),(5,'C','Feb',0);
'''
CASES = [
('E01','''SELECT customer_id, COUNT(*) AS total_orders,
       COUNT(CASE WHEN status = 'paid' THEN 1 END) AS paid_orders
FROM orders WHERE customer_id IS NOT NULL
GROUP BY customer_id ORDER BY customer_id''',[(1,3,2),(3,1,1)]),
('E02','''SELECT c.id FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)
ORDER BY c.id''',[(2,),(4,)]),
('E03','''WITH item_counts AS (
    SELECT order_id, COUNT(*) AS item_count FROM items GROUP BY order_id
), payment_totals AS (
    SELECT order_id, SUM(amount) AS total_paid FROM payments GROUP BY order_id
)
SELECT o.id, COALESCE(i.item_count,0) AS item_count,
       COALESCE(p.total_paid,0) AS total_paid
FROM orders o LEFT JOIN item_counts i ON i.order_id = o.id
LEFT JOIN payment_totals p ON p.order_id = o.id ORDER BY o.id''',[(10,2,100),(11,1,0),(12,0,25),(13,0,0),(14,0,0)]),
('E04','''SELECT id, department, salary, dept_avg
FROM (
    SELECT id, department, salary, active,
           AVG(salary) OVER (PARTITION BY department) AS dept_avg
    FROM employees
) AS contextual
WHERE active = 1 AND salary > dept_avg ORDER BY id''',[(4,'Finance',30,20.0)]),
('E05','''WITH customer_counts AS (
    SELECT c.id, c.country, COUNT(o.id) AS order_count
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
    GROUP BY c.id,c.country
)
SELECT country, AVG(order_count) AS avg_orders
FROM customer_counts GROUP BY country ORDER BY country''',[('IL',1.5),('US',0.5)]),
('E06','''SELECT product,
       SUM(CASE WHEN month = 'Jan' THEN amount END) AS jan_sales,
       SUM(CASE WHEN month = 'Feb' THEN amount END) AS feb_sales
FROM sales WHERE month IN ('Jan','Feb')
GROUP BY product ORDER BY product''',[('A',200,150),('B',200,None),('C',None,0)]),
]
COUNTERS = [
('N01 early global filtering', "SELECT customer_id,COUNT(*) FROM orders WHERE customer_id IS NOT NULL AND status='paid' GROUP BY customer_id ORDER BY customer_id",[(1,2),(3,1)]),
('N02 NOT IN with NULL', 'SELECT id FROM customers WHERE id NOT IN (SELECT customer_id FROM orders) ORDER BY id',[]),
('N03 fan-out', 'SELECT COUNT(i.id),SUM(p.amount) FROM orders o LEFT JOIN items i ON i.order_id=o.id LEFT JOIN payments p ON p.order_id=o.id WHERE o.id=10',[(4,200)]),
('N04 filter before window', 'SELECT id FROM (SELECT id,salary,AVG(salary) OVER(PARTITION BY department) AS dept_avg FROM employees WHERE active=1) WHERE salary>dept_avg ORDER BY id',[(2,),(4,)]),
('N05 wrong COUNT after LEFT JOIN', 'SELECT c.id,COUNT(*) FROM customers c LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.id ORDER BY c.id',[(1,3),(2,1),(3,1),(4,1)]),
('N06 wrong pivot aggregate', "SELECT product,MAX(CASE WHEN month='Jan' THEN amount END) FROM sales GROUP BY product ORDER BY product",[('A',100),('B',200),('C',None)]),
]

def main():
    con = sqlite3.connect(':memory:')
    con.executescript(SETUP)
    print('SQLite', sqlite3.sqlite_version)
    for name,sql,expected in CASES+COUNTERS:
        actual=con.execute(sql).fetchall()
        assert actual == expected, (name,expected,actual)
        print(f'{name}: PASS | expected={expected!r} | actual={actual!r}')
    print(f'{len(CASES)} solution checks and {len(COUNTERS)} counterexample checks passed. Counterexamples pass when the known incorrect result is reproduced.')
    con.close()
if __name__=='__main__': main()
