import sqlite3,re,math,json,datetime,pathlib
from new_cases import C
P=pathlib.Path(__file__).parent
fixture=(P/'fixture.sql').read_text()
def db():
 d=sqlite3.connect(':memory:');d.executescript(fixture)
 def parse_dmy(v):
  try:return datetime.datetime.strptime(v,'%d/%m/%Y').date().isoformat()
  except:return None
 d.create_function('parse_dmy',1,parse_dmy);d.create_function('split_domain',1,lambda x:x[8:].split('/')[0] if x else None)
 return d
def equal(a,b):return math.isclose(a,b,rel_tol=1e-9,abs_tol=1e-9) if isinstance(a,(float,int)) and isinstance(b,(float,int)) else a==b
def compare(rows,expected):return len(rows)==len(expected) and all(len(x)==len(y) and all(equal(a,b) for a,b in zip(x,y)) for x,y in zip(rows,expected))
def sql(c):return c['local'] or re.sub(r'`fdb\.([\w]+)`',r'\1',c['sql'])
for c in C:
 d=db()
 if c['id']=='S01':d.executescript("UPDATE New_Funding_Round SET date='10/01/2024' WHERE id='r01';UPDATE New_Funding_Round SET date='31/02/2024' WHERE id='r02';")
 cur=d.execute(sql(c)); rows=cur.fetchall();c['columns']=[x[0] for x in cur.description];c['passed']=compare(rows,c['expected']);c['actual']=rows
 if not c['passed']:print('FAIL',c['id'],rows,c['expected'])
# Separate discriminating datasets and manually specified expected rows/subsets. No expected values derived from query output.
stress=[
 ('P01','missing_staff_and_funding',"UPDATE New_Company SET raised=100 WHERE id='E';",[('Epsilon','Cyber',2023,None,100),('Gamma','Health',2021,100,300),('Beta','Health',2020,50,200)]),
 ('P01','acquisition_exclusion',"UPDATE New_Company SET acquired_year=2024 WHERE id='B';",[('Gamma','Health',2021,100,300)]),
 ('P02','same_company_month_repeat',"INSERT INTO New_Funding_Round VALUES ('r14','A',100,'2025-01-21');",next(c['expected'] for c in C if c['id']=='P02')),
 ('P04','overlapping_missing_fields',"UPDATE New_Funding_Round SET amount=NULL WHERE id='r11';",[(a,b,None,'Missing company') if a=='r11' else (a,b,v,s) for a,b,v,s in next(c['expected'] for c in C if c['id']=='P04')]),
 ('P08B','missing_investor',"DELETE FROM New_Funding_Round_known_investors WHERE origin_entity_id='r03';",[('Alpha','r01',100,2),('Alpha','r02',200,1),('Alpha','r03',200,0),('Beta','r04',300,2)]),
 ('P10','one_sided_2024',"INSERT INTO New_Funding_Round VALUES ('r14','F',10,'2024-01-01');",[('A',3,1,'Returning'),('B',1,1,'Returning'),('C',0,1,'New'),('D',0,1,'New'),('F',1,0,'Inactive'),('G',0,2,'New'),('X',0,1,'New')]),
 ('P14A','last_round_tie',"INSERT INTO New_Funding_Round VALUES ('r99','A',42,'2025-01-20');",[('Alpha','r99','2025-01-20',42),('Beta','r05','2025-01-15',None),('Cedar','r06','2025-01-10',50),('Delta','r07','2025-02-15',150),('Gamma','r09','2025-03-21',100)]),
 ('X04','positive_candidate',"INSERT INTO New_Funding_Round VALUES ('r14','F',10,'2024-01-01');INSERT INTO New_Company_news VALUES ('n6','F','N9');",[('F','Futura')]),
 ('S02','url_path',"UPDATE New_Company SET homepage='https://alpha.test/path/page' WHERE id='A';",next(c['expected'] for c in C if c['id']=='S02')),
]
checks=[]
for cid,label,change,expect in stress:
 c=next(c for c in C if c['id']==cid);d=db();d.executescript(change);rows=d.execute(sql(c)).fetchall();ok=compare(rows,expect);checks.append(dict(id=cid,check=label,passed=ok,expected=expect,actual=rows))
 if not ok:print('STRESS FAIL',label,rows,expect)
# Mutants test semantic decisions, use base data except where noted.
mutants=[('P08A','wrong_count_star', 'COUNT(f.id)','COUNT(*)'),('P08C','wrong_sum_distinct','SUM(amount)','SUM(DISTINCT amount)'),('P12A','wrong_population','WHERE x.sector=c.sector','WHERE x.sector=c.sector AND x.founded_year>=2018'),('P14B','rank_gap','DENSE_RANK()','RANK()'),('P16','wrong_last_value_frame','UNBOUNDED FOLLOWING','CURRENT ROW'),('P18','row_count_not_time','ORDER BY julianday(date) RANGE BETWEEN 29 PRECEDING','ORDER BY date,id ROWS BETWEEN 2 PRECEDING'),('W03','wrong_count_unit','COUNT(DISTINCT CASE WHEN f.id IS NOT NULL THEN c.id END)','COUNT(CASE WHEN f.id IS NOT NULL THEN c.id END)'),('W05','wrong_period','p.month=date(m.month,\'-1 month\')','p.month=(SELECT MAX(z.month) FROM m z WHERE z.month<m.month)')]
negative=[]
for cid,label,a,b in mutants:
 c=next(c for c in C if c['id']==cid);original=sql(c);assert a in original,(cid,a);rows=db().execute(original.replace(a,b)).fetchall();detected=not compare(rows,c['expected']);negative.append(dict(id=cid,check=label,detected=detected,actual=rows))
 if not detected:print('MUTANT NOT DETECTED',label)
report=dict(sqlite=sqlite3.sqlite_version,cases=[{k:c[k] for k in ['id','passed','expected','actual']} for c in C],stress=checks,mutants=negative)
(P/'test-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
(P/'cases.json').write_text(json.dumps(C,ensure_ascii=False,indent=2))
print('cases',sum(c['passed'] for c in C),len(C),'stress',sum(x['passed'] for x in checks),len(checks),'mutants',sum(x['detected'] for x in negative),len(negative))
assert all(c['passed'] for c in C) and all(x['passed'] for x in checks) and all(x['detected'] for x in negative)
