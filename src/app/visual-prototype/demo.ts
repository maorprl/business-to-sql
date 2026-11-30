export const question = "מי הלקוחות המובילים בכל אזור לפי הכנסה מהזמנות ששולמו?";
export const incomplete = "מי הלקוחות המובילים בכל אזור?";
export const orderRows = [
  [101, 1, "paid", 350], [102, 1, "paid", 150], [103, 1, "pending", 120],
  [104, 2, "paid", 300], [105, 2, "paid", 200], [106, 3, "paid", 240],
  [107, 4, "paid", 420], [108, 5, "paid", 330],
] as const;
export const customers = [[1, "צפון"], [2, "צפון"], [3, "צפון"], [4, "דרום"], [5, "דרום"]] as const;

export type Source = { id: string; name: string; kind: string; tables: Record<string, string[][]>; updated?: string };
export const demo: Source = {
  id: "demo", name: "מסחר מקוון", kind: "הדמיית BigQuery",
  tables: {
    orders: [["order_id", "INT64", "מזהה הזמנה ייחודי"], ["customer_id", "INT64", "מזהה הלקוח"], ["status", "STRING", "סטטוס תשלום"], ["amount", "NUMERIC", "סכום בש״ח"]],
    customers: [["customer_id", "INT64", "מזהה לקוח ייחודי"], ["region", "STRING", "אזור הלקוח"]],
  },
};
export const noSource: Source = { id: "none", name: "ללא מקור", kind: "סכימה חסרה", tables: {} };

export const stages = [
  ["התוצאה הרצויה", ["עמודות התוצאה", "שורות התוצאה", "מיון והגבלת התוצאה"]],
  ["מקורות הנתונים", ["מקורות ותפקידים", "רמות הפירוט של המקורות", "קשרים וקרדינליות", "אופי שילוב הנתונים", "זמינות אוכלוסייה"]],
  ["תנאים והיקף", ["מטרת התנאי וסוגו", "רמת התנאי", "תחולת התנאי", "יחסים לוגיים בין תנאים"]],
  ["היקף החישוב", ["רמת החישוב", "אוכלוסיית החישוב", "תלות בין שורות", "תלויות בין חישובים", "כללי החישוב"]],
] as const;

export const visualTypes = [
  ["קיבוץ ואגרגציה", "totals"], ["קשרים וקרדינליות", "matching"], ["סינון לפני ואחרי", "filter"],
  ["צירוף וריבוי שורות", "matching"], ["תלויות CTE", "totals"], ["פונקציות חלון", "ranking"], ["זרימת פתרון לוגית", "output"],
] as const;

export function solution(min: number) {
  const paid = orderRows.filter(row => row[2] === "paid");
  const totals = customers.map(([id, region]) => ({
    id, region, revenue: paid.filter(row => row[1] === id).reduce((sum, row) => sum + row[3], 0),
  }));
  const eligible = totals.filter(row => row.revenue >= min);
  const ranked = eligible.map(row => ({
    ...row, rank: 1 + eligible.filter(other => other.region === row.region && other.revenue > row.revenue).length,
  }));
  const output = ranked.filter(row => row.rank === 1).sort((a, b) => (a.region < b.region ? -1 : a.region > b.region ? 1 : 0) || a.id - b.id);
  const segments = [
    { id: "filter", title: "הזמנות ששולמו", why: "סטטוס התשלום חל על הזמנה בודדת.", how: "שומר רק הזמנות ששולמו. כל שורה עדיין מייצגת הזמנה.", pattern: "F3-P01", decision: "D13", rule: "A14", finding: "3.2", alternative: "סינון בתוך SUM שומר את הלקוחות ללא הזמנות ששולמו ולכן דורש טיפול נוסף באוכלוסייה.", code: "WITH paid_orders AS (\n  SELECT customer_id, amount\n  FROM `demo.orders`\n  WHERE status = 'paid'\n)," },
    { id: "totals", title: "סכום לכל לקוח", why: "סף ההכנסה חל על סכום ללקוח.", how: "מאחד הזמנות ששולמו לשורה אחת ללקוח ומסנן קבוצות לפי הסף.", pattern: "F4-P02", decision: "D17", rule: "A10", finding: "4.1", alternative: "פונקציית חלון שומרת שורה להזמנה ודורשת שלב נוסף כדי לקבל שורה אחת ללקוח.", code: "customer_totals AS (\n  SELECT customer_id, SUM(amount) AS revenue\n  FROM paid_orders\n  GROUP BY customer_id\n  HAVING SUM(amount) >= " + min + "\n)," },
    { id: "matching", title: "שיוך לקוחות לאזורים", why: "האזור מוגדר בטבלת הלקוחות.", how: "מצרף לכל לקוח זכאי את האזור שלו לפי המזהה המוצהר. בדוגמה כל לקוח מתאים לשורה אחת.", pattern: "F1-P02", decision: "D08", rule: "A01", finding: "2.3", alternative: "צירוף ההזמנות לפני הקיבוץ יכול להיות שקול כשייחודיות מפתח הלקוח מובטחת. הצירוף אחרי הקיבוץ שומר את פעולת ההעשרה ברמת לקוח.", code: "regional_customers AS (\n  SELECT t.customer_id, c.region, t.revenue\n  FROM customer_totals AS t\n  JOIN `demo.customers` AS c USING (customer_id)\n)," },
    { id: "ranking", title: "דירוג בתוך אזור", why: "לקוחות עם הכנסה מרבית זהה חולקים את המקום הראשון.", how: "מחשב דירוג נפרד בכל אזור, בסדר הכנסה יורד.", pattern: "F4-P07", decision: "D19", rule: "A13", finding: "4.3", alternative: "ROW_NUMBER מחזיר מוביל יחיד ודורש כלל הכרעה לקשרים.", code: "ranked AS (\n  SELECT *, RANK() OVER (\n    PARTITION BY region ORDER BY revenue DESC\n  ) AS revenue_rank\n  FROM regional_customers\n)" },
    { id: "output", title: "בחירת המובילים", why: "כל הלקוחות במקום הראשון צריכים להופיע.", how: "משאיר את בעלי דירוג 1 וממיין לפי אזור ומזהה לקוח.", pattern: "F3-P03", decision: "D13", rule: "A15", finding: "3.2", alternative: "ב־BigQuery אפשר לסנן תוצאת חלון באמצעות QUALIFY באותו בלוק.", code: "SELECT region, customer_id, revenue\nFROM ranked\nWHERE revenue_rank = 1\nORDER BY region, customer_id;" },
  ];
  return { paid, totals, eligible, ranked, output, segments };
}
export type Segment = ReturnType<typeof solution>["segments"][number];
