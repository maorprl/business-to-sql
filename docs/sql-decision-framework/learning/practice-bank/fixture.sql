CREATE TABLE New_Company(id TEXT,name TEXT,sector TEXT,founded_year INTEGER,employees_exact INTEGER,employees_overall_exact INTEGER,type TEXT,raised INTEGER,publicly_raised INTEGER,acquired_year INTEGER,acquired_by_key TEXT,country TEXT,tag_line TEXT,homepage TEXT,created_date TEXT,last_modification_date TEXT);
INSERT INTO New_Company VALUES
('A','Alpha','Health',2010,100,200,'Startup',100,70,2014,'G','Israel',' Care ','https://alpha.test','2024-01-01T22:30:00Z','2024-01-02T00:30:00Z'),
('B','Beta','Health',2020,50,100,'Startup',200,50,NULL,NULL,'Israel','','https://beta.test','2024-01-02T08:00:00Z','2024-01-02T10:00:00Z'),
('C','Cedar','Cyber',2018,50,50,'Startup',0,0,2017,'A','Israel',NULL,NULL,'2024-01-03T08:00:00Z','2024-01-03T10:00:00Z'),
('D','Delta','Cyber',2022,20,40,'Startup',100,100,NULL,NULL,'Israel','Security','https://delta.test','2024-01-04T08:00:00Z','2024-01-04T11:00:00Z'),
('E','Epsilon','Cyber',2023,NULL,NULL,'Startup',NULL,NULL,NULL,NULL,'Israel','  ',NULL,'bad','bad'),
('F','Futura','Food',2015,0,10,'Other',50,0,NULL,NULL,'US','Food','https://futura.test','2024-01-05T08:00:00Z','2024-01-05T09:00:00Z'),
('G','Gamma','Health',2021,100,100,'Startup',300,150,NULL,NULL,'US','Health','https://gamma.test','2024-01-06T08:00:00Z','2024-01-06T10:00:00Z'),
('H','Horizon','Food',2024,10,20,'Other',NULL,NULL,NULL,NULL,'US',NULL,NULL,'2024-01-07T08:00:00Z','2024-01-07T10:00:00Z');
CREATE TABLE New_Funding_Round(id TEXT,startup TEXT,amount INTEGER,date TEXT);
INSERT INTO New_Funding_Round VALUES
('r01','A',100,'2024-01-10'),('r02','A',200,'2024-03-05'),('r03','A',200,'2024-03-05'),('r04','B',300,'2024-03-20'),('r05','B',NULL,'2025-01-15'),('r06','C',50,'2025-01-10'),('r07','D',150,'2025-02-15'),('r08','G',300,'2025-03-01'),('r09','G',100,'2025-03-21'),('r10','X',80,'2025-03-28'),('r11',NULL,10,'2025-04-01'),('r12','A',100,'2025-01-20'),('r13','F',40,'2015-06-01');
CREATE TABLE New_Funding_Round_known_investors(id TEXT,origin_entity_id TEXT,known_investors TEXT);
INSERT INTO New_Funding_Round_known_investors VALUES ('i1','r01','G'),('i2','r01','B'),('i3','r02','G'),('i4','r03','G'),('i5','r04','G'),('i6','r04','A'),('i7','r04','A'),('i8','r07','A');
CREATE TABLE New_Company_news(id TEXT,origin_entity_id TEXT,news_id TEXT);
INSERT INTO New_Company_news VALUES ('n1','A','N1'),('n2','A','N2'),('n3','B','N3'),('n4','B','N3'),('n5','E','N4');
