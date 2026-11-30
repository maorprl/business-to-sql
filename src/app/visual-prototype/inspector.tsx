"use client";

import { useState, type ReactNode } from "react";
import { stages } from "../../components/analysis-stages";
import { customers, orderRows, solution, visualTypes, type Segment } from "./demo";

const tabNames = ["ניתוח", "החלטות", "SQL", "המחשות"];
const states = { known: "ידוע", derived: "נגזר", assumption: "הנחה", missing: "חסר", na: "לא רלוונטי" };
type Status = keyof typeof states;
type Finding = [Status, ReactNode];
const sqlTokens = /(\b(?:WITH|AS|SELECT|FROM|WHERE|GROUP BY|HAVING|JOIN|USING|OVER|PARTITION BY|ORDER BY|DESC|SUM|RANK)\b|'[^']*'|`[^`]*`|\b\d+\b)/g;

function Table({ headers, rows, caption }: { headers: string[]; rows: (string | number)[][]; caption: string }) {
  return <div className="table-wrap"><table><caption>{caption}</caption>
    <thead><tr>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, i) => <td key={i}><bdi>{cell}</bdi></td>)}</tr>)}</tbody>
  </table>{!rows.length && <p>אין שורות העומדות בתנאי.</p>}</div>;
}

function Visual({ type, data, min, jump }: {
  type: number; data: ReturnType<typeof solution>; min: number; jump: (segment: string) => void;
}) {
  const [before, setBefore] = useState(true);
  const [region, setRegion] = useState("צפון");
  const target = visualTypes[type][1];
  const orders = data.paid;
  const sample = data.eligible.find(row => row.id === 1) ?? data.eligible[0];
  const fanout = sample ? orders.filter(row => row[1] === sample.id) : [];
  return <section className="card visual">
    <span className="tag">נתונים סינתטיים</span>
    {type === 0 && <>
      <h3>מהזמנות לשורה אחת ללקוח</h3>
      <p>מחברים את הסכומים של ההזמנות ששולמו. סף ההכנסה חל על הסכום המצטבר.</p>
      <Table caption="סכומי לקוחות לפני בדיקת הסף" headers={["לקוח", "סכומים בש״ח", "סך הכנסה", "עמידה בסף"]} rows={data.totals.map(row => [row.id, orders.filter(order => order[1] === row.id).map(order => order[3]).join(" + "), row.revenue, row.revenue >= min ? "כן" : "לא"])} />
    </>}
    {type === 1 && <>
      <h3>מפתח הלקוח מחבר בין המקורות</h3>
      <div className="flow"><button onClick={() => jump("filter")}><bdi>orders</bdi><small>מספר הזמנות ללקוח</small></button><span aria-hidden="true">←</span><button onClick={() => jump("matching")}><bdi>customers</bdi><small>שורה אחת ללקוח</small></button></div>
      <p>יחס רבים לאחד מוצהר בסכימת ההדגמה. אחרי האגרגציה, לכל שורת לקוח זכאי יש התאמה יחידה באזור.</p>
      <Table caption="מפתחות ואזורי לקוחות" headers={["מזהה לקוח", "אזור"]} rows={customers.map(row => [...row])} />
    </>}
    {type === 2 && <>
      <h3>אילו הזמנות נכנסות לחישוב?</h3>
      <div className="chips"><button aria-pressed={before} onClick={() => setBefore(true)}>לפני הסינון · {orderRows.length}</button><button aria-pressed={!before} onClick={() => setBefore(false)}>אחרי הסינון · {orders.length}</button></div>
      <Table caption={before ? "אוכלוסיית המקור" : "הזמנות במצב שולם"} headers={["הזמנה", "לקוח", "סטטוס", "סכום בש״ח"]} rows={(before ? orderRows : orders).map(row => [...row])} />
    </>}
    {type === 3 && <>
      <h3>הצירוף שומר שורה אחת ללקוח</h3>
      <p>{sample ? `ללקוח ${sample.id} יש ${fanout.length} הזמנות ששולמו. צירוף סכום הלקוח בחזרה להזמנות ישכפל אותו לפי מספר ההזמנות. בפועל מצרפים את טבלת הלקוחות הייחודית.` : "אין לקוחות זכאים בסף הנוכחי ולכן הצירוף ריק."}</p>
      {sample && <Table caption="חלופה סינתטית · צירוף בחזרה להזמנות" headers={["לקוח", "הזמנה", "סכום לקוח משוכפל"]} rows={fanout.map(order => [sample.id, order[0], sample.revenue])} />}
      <Table caption="צירוף בפועל לאחר האגרגציה" headers={["לקוח", "סכום לפני הצירוף", "אזור אחרי הצירוף"]} rows={data.eligible.map(row => [row.id, row.revenue, row.region])} />
    </>}
    {type === 4 && <>
      <h3>כל שלב משתמש בתוצר של השלב הקודם</h3>
      <div className="flow vertical">{["paid_orders", "customer_totals", "regional_customers", "ranked"].map((name, index) => <button key={name} onClick={() => jump(data.segments[index].id)}><code dir="ltr">{name}</code><small>{data.segments[index].title}</small></button>)}</div>
    </>}
    {type === 5 && <>
      <h3>דירוג עצמאי בכל אזור</h3>
      <p>לקוחות עם סכום זהה מקבלים אותו דירוג. החלון שומר שורה לכל לקוח.</p>
      <div className="chips">{["צפון", "דרום"].map(item => <button key={item} aria-pressed={item === region} onClick={() => setRegion(item)}>{item}</button>)}</div>
      <Table caption={`מחיצת אזור ${region}`} headers={["לקוח", "הכנסה בש״ח", "דירוג"]} rows={data.ranked.filter(row => row.region === region).sort((a, b) => a.rank - b.rank || a.id - b.id).map(row => [row.id, row.revenue, row.rank])} />
    </>}
    {type === 6 && <>
      <h3>מהמקור עד רשימת המובילים</h3>
      <div className="flow vertical">{data.segments.map((item, index) => <button key={item.id} onClick={() => jump(item.id)}><span>{item.title}</span><small>{[orders.length + " הזמנות", data.eligible.length + " לקוחות זכאים", data.eligible.length + " לקוחות עם אזור", data.ranked.length + " לקוחות מדורגים", data.output.length + " מובילים"][index]}</small></button>)}</div>
      <Table caption="תוצאה צפויה בדוגמה" headers={["אזור", "לקוח", "הכנסה בש״ח"]} rows={data.output.map(row => [row.region, row.id, row.revenue])} />
    </>}
    <button className="text-button" onClick={() => jump(target)}>מעבר לקטע השאילתה ←</button>
  </section>;
}

export type Phase = "idle" | "loading" | "clarify" | "error" | "quota" | "paused" | "done";
export default function Inspector({ phase, step, min: currentMin, schemaKnown: currentSchema, revision, revisions, stale, tab, setTab, selected, setSelected, ask, collapse, expanded }: {
  phase: Phase; step: number; min: number; schemaKnown: boolean; revision: number; stale: boolean;
  revisions: { number: number; min: number; schemaKnown: boolean }[];
  tab: number; setTab: (tab: number) => void; selected: string; setSelected: (id: string) => void;
  ask: (text: string) => void; collapse: () => void; expanded: boolean;
}) {
  const [showNa, setShowNa] = useState(false);
  const [detail, setDetail] = useState(false);
  const [visual, setVisual] = useState(6);
  const [copy, setCopy] = useState("");
  const [finding, setFinding] = useState("");
  const [version, setVersion] = useState({ current: 0, viewed: 0 });
  const archived = phase === "done" && version.current === revision ? revisions.find(item => item.number === version.viewed && item.number !== revision) : undefined;
  const min = archived?.min ?? currentMin;
  const schemaKnown = archived?.schemaKnown ?? currentSchema;
  const data = solution(min);
  const segment = data.segments.find(item => item.id === selected) ?? data.segments[0];
  const completed = phase === "done" ? 4 : step;
  const findings: Finding[][] = [
    [["known", "אזור, מזהה לקוח והכנסה מהזמנות ששולמו."], ["derived", "שורה לכל לקוח במקום הראשון באזור. כל המובילים בשוויון נכללים."], ["derived", "מיון תצוגה לפי אזור ומזהה לקוח."]],
    [[schemaKnown ? "known" : "missing", schemaKnown ? "הזמנות מספקות סכומים. לקוחות מספקים אזור." : "סכימת המקור חסרה או שונה מסכימת ההדגמה. הטבלאות בשאילתה הן דוגמה."], [schemaKnown ? "known" : "assumption", "שורה להזמנה במקור ההזמנות ושורה ללקוח במקור הלקוחות."], [schemaKnown ? "known" : "assumption", "בדוגמה לכל הזמנה לקוח אחד, ולכל לקוח ייתכנו מספר הזמנות."], ["derived", "העשרת סכומי הלקוחות באזור לפי מפתח הלקוח."], ["derived", "האזורים מיוצגים באמצעות לקוחות זכאים עם הזמנות ששולמו."]],
    [["known", "הזמנות ששולמו בלבד. התוצאה כוללת את המובילים באזור."], ["derived", "תשלום ברמת הזמנה, סף ברמת לקוח ודירוג ברמת אזור."], ["derived", `סף הכנסה של ${min} ש״ח חל לפני הדירוג.`], ["na", "אין תנאי מורכב הדורש הכרעה בין צירופי תנאים."]],
    [["derived", "סכום לכל לקוח ודירוג לקוחות בתוך אזור."], ["known", "רק הזמנות ששולמו נכללות בסכום."], ["derived", "הדירוג תלוי בסכומי יתר הלקוחות באותו אזור."], ["derived", "הסכום מחושב לפני קביעת הזכאות ולפני הדירוג."], ["known", "סכימה בש״ח. הכנסות זהות מקבלות דירוג זהה."]],
  ];
  const jump = (id: string) => { setSelected(id); setTab(2); setCopy(""); };
  function openVisual(item: Segment) {
    const index = visualTypes.findIndex(type => type[1] === item.id);
    setVisual(Math.max(0, index)); setTab(3);
  }
  function openFinding(item: Segment) {
    setFinding(item.finding); setDetail(true); setTab(0);
  }
  async function copySql() {
    try {
      await navigator.clipboard.writeText(data.segments.map(item => item.code).join("\n"));
      setCopy("השאילתה הועתקה");
    } catch { setCopy("ההעתקה לא זמינה. אפשר לסמן את הקוד ולהעתיק ידנית."); }
  }
  return <>
    <header className="panel-head"><div><h2>מרחב הפתרון</h2><small>{revision ? `גרסה ${revision}` : "ניתוח, החלטות ושאילתה"}</small></div><button aria-expanded={expanded} onClick={collapse}>כיווץ</button></header>
    <div className="tabs" role="tablist" aria-label="מרחב הפתרון">{tabNames.map((name, index) => <button
      role="tab" id={`prototype-tab-${index}`} aria-controls="prototype-tabpanel" aria-selected={tab === index} tabIndex={tab === index ? 0 : -1}
      key={name} onClick={() => setTab(index)} onKeyDown={event => {
        const next = { ArrowLeft: (tab + 1) % 4, ArrowRight: (tab + 3) % 4, Home: 0, End: 3 }[event.key];
        if (next !== undefined) { event.preventDefault(); setTab(next); document.getElementById(`prototype-tab-${next}`)?.focus(); }
      }}>{name}</button>)}</div>
    <div className="inspect-scroll" role="tabpanel" id="prototype-tabpanel" aria-labelledby={`prototype-tab-${tab}`} tabIndex={0}>
      {phase === "done" && revisions.length > 1 && <label className="revision">גרסת פתרון <select value={archived?.number ?? revision} onChange={event => { setVersion({ current: revision, viewed: Number(event.target.value) }); setCopy(""); }}>{[...revisions].reverse().map(item => <option key={item.number} value={item.number}>{item.number === revision ? `גרסה ${item.number} · נוכחית` : `גרסה ${item.number} · קודמת`}</option>)}</select></label>}
      {stale && <div className="notice warn">בקשת עדכון פתוחה. תוצרי הגרסה הקודמת אינם מוצגים.</div>}
      {tab === 0 && <>
        <div className="split intro"><div><h3>ניתוח הדרישה</h3><small>ארבעת שלבי הניתוח</small></div><label className="check"><input type="checkbox" checked={detail} onChange={event => setDetail(event.target.checked)} /> פירוט מתודולוגי</label></div>
        {detail && <label className="check"><input type="checkbox" checked={showNa} onChange={event => setShowNa(event.target.checked)} /> הצגת סעיפים לא רלוונטיים</label>}
        <ol className="stages">{stages.map(([title, sections], index) => {
          const ready = index < completed;
          const active = phase === "loading" && index === completed;
          const text = ["המובילים בכל אזור, כולל שוויון במקום הראשון.", schemaKnown ? "שתי טבלאות בסכימת ההדגמה." : "נדרשת סכימה תואמת לשאילתה המותנית.", `הזמנות ששולמו וסף הכנסה של ${min} ש״ח.`, "סכום ללקוח, ואחריו דירוג בתוך אזור."][index];
          return <li className={active ? "active-stage" : ""} key={title}><div className="stage-top"><span className={`step ${ready ? "complete" : ""}`}>{ready ? "✓" : index + 1}</span><div><h4>{title}</h4><small>{ready ? text : active ? "בניתוח כעת" : phase === "clarify" && index === 0 ? "ממתין להבהרה" : "ממתין"}</small></div></div>
            {detail && <div className="findings">{sections.map((label, item) => {
              const [status, description] = findings[index][item];
              const id = `${index + 1}.${item + 1}`;
              if (status === "na" && ready && !showNa) return null;
              return <details key={id} open={finding === id ? true : undefined}><summary><code dir="ltr">{id}</code> {label} <span className={`tag ${ready ? status : ""}`}>{ready ? states[status] : "ממתין"}</span></summary><p>{ready ? description : "הממצא יופיע עם השלמת השלב."}</p></details>;
            })}</div>}
          </li>;
        })}</ol>
      </>}
      {tab !== 0 && phase !== "done" && <div className="card empty"><h3>{tabNames[tab]} יופיעו כאן</h3><p>הממצאים הזמינים מוצגים בלשונית הניתוח.</p><button onClick={() => setTab(0)}>פתיחת הניתוח</button></div>}
      {tab === 1 && phase === "done" && <>
        <h3>למה נבחרה הגישה הזאת?</h3>
        {data.segments.map(item => <article className={`card decision ${selected === item.id ? "chosen" : ""}`} key={item.id} id={`decision-${item.id}`}>
          <h4>{item.title}</h4><p>{item.why}</p>
          <details><summary>תבנית, פריט החלטה, כלל וחלופה</summary>
            <dl><dt>תבנית</dt><dd><code dir="ltr">{item.pattern}</code></dd><dt>פריט החלטה</dt><dd><code dir="ltr">{item.decision}</code></dd><dt>כלל בחירת חלופה</dt><dd><code dir="ltr">{item.rule}</code></dd><dt>חלופה</dt><dd>{item.alternative}</dd></dl>
            <div className="chips"><button onClick={() => openFinding(item)}>ממצא <bdi>{item.finding}</bdi></button><button onClick={() => jump(item.id)}>קטע בשאילתה</button></div>
          </details>
        </article>)}
      </>}
      {tab === 2 && phase === "done" && <>
        <div className="split intro"><div><h3>השאילתה</h3><small>{schemaKnown ? "לסכימת ההדגמה" : "דוגמה מותנית · נדרשת התאמה לסכימה"}</small></div><button onClick={() => void copySql()}>העתקת SQL</button></div>
        <div aria-live="polite" className="copy-status">{copy}</div>
        <p className="notice">מצב אימות בהדגמה · דוגמה סינתטית. בדיקת מנוע והרצה טרם בוצעו.</p>
        <div className="codebox" dir="ltr" aria-label="שאילתה לפי קטעים">{data.segments.map(item => <button key={item.id} aria-pressed={item.id === segment.id} aria-label={item.title} onClick={() => setSelected(item.id)}><code>{item.code.split(sqlTokens).map((token, index) => <span key={index} className={index % 2 ? (token.startsWith("'") || token.startsWith("`") ? "literal" : "keyword") : undefined}>{token}</span>)}</code></button>)}</div>
        <section className="card sql-info"><h4>{segment.title}</h4><p>{segment.how}</p>
          <div className="chips"><button onClick={() => { setTab(1); requestAnimationFrame(() => document.getElementById(`decision-${segment.id}`)?.scrollIntoView({ block: "nearest" })); }}>למה נבחר?</button><button onClick={() => openVisual(segment)}>פתיחת המחשה</button>{!archived && <button onClick={() => ask(`איך עובד הקטע ״${segment.title}״?`)}>שאלה על הקטע</button>}</div>
          <details><summary>סדר העיבוד הלוגי</summary><ol>{data.segments.map(item => <li key={item.id}><button aria-pressed={item.id === selected} onClick={() => setSelected(item.id)}>{item.title}</button></li>)}</ol><p>בכל בלוק המקור והסינון נקבעים לפני עמודות התוצאה. קיבוץ מקדים את הסינון לפי סכום.</p></details>
        </section>
      </>}
      {tab === 3 && phase === "done" && <>
        <label className="field">סוג המחשה<select value={visual} onChange={event => setVisual(Number(event.target.value))}>{visualTypes.map(([name], index) => <option key={name} value={index}>{name}</option>)}</select></label>
        <Visual key={visual} type={visual} data={data} min={min} jump={jump} />
      </>}
    </div>
  </>;
}
