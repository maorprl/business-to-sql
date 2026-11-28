"""F6 SQLite reproducible tests: exact row bags, schema and explicitly ordered results."""
import sqlite3
from collections import Counter

con=sqlite3.connect(':memory:')
con.executescript('''
CREATE TABLE sales(id INTEGER PRIMARY KEY, product TEXT, month TEXT, amount REAL);
INSERT INTO sales VALUES (1,'A','Jan',10),(2,'A','Jan',20),(3,'A','Feb',15),(4,'B','Jan',0),(5,'B','Feb',NULL),(6,'C','Mar',40);
CREATE TABLE wide(id INTEGER PRIMARY KEY, product TEXT, jan REAL, feb REAL);
INSERT INTO wide VALUES (1,'A',30,15),(2,'B',0,NULL),(3,'A',30,15);
CREATE TABLE scores(id INTEGER PRIMARY KEY, score REAL);
INSERT INTO scores VALUES (1,2),(2,10),(3,10),(4,NULL),(5,1.234);
''')
passed=0
def check(name, sql, expected, columns=None, ordered=False):
    global passed
    cur=con.execute(sql); actual=cur.fetchall()
    assert (actual==expected if ordered else Counter(actual)==Counter(expected)), (name,actual,expected)
    if columns is not None: assert [d[0] for d in cur.description]==columns, (name,cur.description)
    passed+=1; print('PASS',name)
check('01 explicit projection','SELECT product,month FROM sales',[('A','Jan'),('A','Jan'),('A','Feb'),('B','Jan'),('B','Feb'),('C','Mar')],['product','month'])
check('02 projection preserves duplicate values','SELECT product FROM sales',[('A',),('A',),('A',),('B',),('B',),('C',)])
check('03 counterexample distinct changes population','SELECT DISTINCT product FROM sales',[('A',),('B',),('C',)])
check('04 alias and column order','SELECT amount AS revenue, product AS product_name FROM sales WHERE id=1',[(10,'A')],['revenue','product_name'])
check('05 computed value projection','SELECT id, amount*2 AS doubled FROM sales WHERE id IN (1,5)',[(1,20),(5,None)],['id','doubled'])
check('06 pivot sum','SELECT product,SUM(CASE WHEN month=\'Jan\' THEN amount END) jan,SUM(CASE WHEN month=\'Feb\' THEN amount END) feb FROM sales GROUP BY product',[('A',30,15),('B',0,None),('C',None,None)])
check('07 pivot count events not non-null values','SELECT product,COUNT(CASE WHEN month=\'Feb\' THEN 1 END) n FROM sales GROUP BY product',[('A',1),('B',1),('C',0)])
check('08 pivot count nonnull measures','SELECT product,COUNT(CASE WHEN month=\'Feb\' THEN amount END) n FROM sales GROUP BY product',[('A',1),('B',0),('C',0)])
check('09 counterexample MAX discards repeated sales','SELECT product,MAX(CASE WHEN month=\'Jan\' THEN amount END) jan FROM sales GROUP BY product',[('A',20),('B',0),('C',None)])
check('10 explicitly requested zero','SELECT product,COALESCE(SUM(CASE WHEN month=\'Feb\' THEN amount END),0) feb FROM sales GROUP BY product',[('A',15),('B',0),('C',0)])
check('11 pivot missing vs unknown diagnostics','SELECT product,COUNT(CASE WHEN month=\'Feb\' THEN 1 END),COUNT(CASE WHEN month=\'Feb\' THEN amount END) FROM sales GROUP BY product',[('A',1,1),('B',1,0),('C',0,0)])
check('12 counterexample extra grouping key','SELECT product,id,SUM(CASE WHEN month=\'Jan\' THEN amount END) FROM sales GROUP BY product,id',[('A',1,10),('A',2,20),('A',3,None),('B',4,0),('B',5,None),('C',6,None)])
check('13 unpivot keeps nulls and keys','SELECT id,product,\'Jan\' month,jan amount FROM wide UNION ALL SELECT id,product,\'Feb\',feb FROM wide',[(1,'A','Jan',30),(2,'B','Jan',0),(3,'A','Jan',30),(1,'A','Feb',15),(2,'B','Feb',None),(3,'A','Feb',15)],['id','product','month','amount'])
check('14 unpivot explicit null exclusion','SELECT id,\'Jan\',jan FROM wide WHERE jan IS NOT NULL UNION ALL SELECT id,\'Feb\',feb FROM wide WHERE feb IS NOT NULL',[(1,'Jan',30),(2,'Jan',0),(3,'Jan',30),(1,'Feb',15),(3,'Feb',15)])
check('15 unpivot duplicate projected rows retained','SELECT product,\'Jan\',jan FROM wide UNION ALL SELECT product,\'Feb\',feb FROM wide',[('A','Jan',30),('B','Jan',0),('A','Jan',30),('A','Feb',15),('B','Feb',None),('A','Feb',15)])
check('16 counterexample UNION loses occurrences','SELECT product,\'Jan\',jan FROM wide UNION SELECT product,\'Feb\',feb FROM wide',[('A','Jan',30),('B','Jan',0),('A','Feb',15),('B','Feb',None)])
check('17 intermediate unpivot then aggregate',"WITH long AS (SELECT 'Jan' m,jan v FROM wide UNION ALL SELECT 'Feb',feb FROM wide) SELECT m,SUM(v) FROM long GROUP BY m",[('Jan',60),('Feb',30)])
check('18 unpivot cannot recover original transactions',"WITH p AS (SELECT product,SUM(CASE WHEN month='Jan' THEN amount END) jan FROM sales GROUP BY product) SELECT product,jan FROM p WHERE product='A'",[('A',30)])
check('19 round numeric','SELECT ROUND(score,2),typeof(ROUND(score,2)) FROM scores WHERE id=5',[(1.23,'real')])
check('20 format text','SELECT printf(\'%.2f\',score),typeof(printf(\'%.2f\',score)) FROM scores WHERE id=5',[('1.23','text')])
check('21 counterexample formatting null as zero','SELECT printf(\'%.2f\',score) FROM scores WHERE id=4',[('0.00',)])
check('22 preserve null while formatting','SELECT CASE WHEN score IS NOT NULL THEN printf(\'%.2f\',score) END FROM scores WHERE id=4',[(None,)])
check('23 order numeric with tie and null rule','SELECT id FROM scores ORDER BY score DESC NULLS LAST,id',[(2,),(3,),(1,),(5,),(4,)],ordered=True)
check('24 counterexample lexicographic sort','SELECT id FROM scores WHERE id IN (1,2) ORDER BY CAST(score AS TEXT)',[(2,),(1,)],ordered=True)
check('25 order by alias','SELECT id,score AS points FROM scores WHERE id IN (1,2,3) ORDER BY points DESC,id',[(2,10),(3,10),(1,2)],ordered=True)
check('26 final ordering after union',"SELECT id,'Jan' m FROM wide UNION ALL SELECT id,'Feb' FROM wide ORDER BY id,m",[(1,'Feb'),(1,'Jan'),(2,'Feb'),(2,'Jan'),(3,'Feb'),(3,'Jan')],ordered=True)
check('27 select subset then display order',"WITH top AS (SELECT id,score FROM scores ORDER BY score DESC NULLS LAST,id LIMIT 2) SELECT id FROM top ORDER BY id DESC",[(3,),(2,)],ordered=True)
check('28 sorting does not filter','SELECT id FROM scores ORDER BY id DESC',[(5,),(4,),(3,),(2,),(1,)],ordered=True)
check('29 counterexample early rounding','SELECT SUM(ROUND(x,1)),ROUND(SUM(x),1) FROM (SELECT 0.04 x UNION ALL SELECT 0.04)',[(0,0.1)])
check('30 retain key in intermediate','WITH p AS (SELECT id,product FROM sales) SELECT id FROM p WHERE product=\'A\'',[(1,),(2,),(3,)])
print(f'{passed}/{passed} PASS — SQLite {sqlite3.sqlite_version}')
