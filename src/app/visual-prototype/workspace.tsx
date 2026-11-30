"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { demo, incomplete, noSource, question, solution, type Source } from "./demo";
import Inspector, { type Phase } from "./inspector";
import Sources from "./sources";

type Message = { from: "user" | "advisor"; text: string };
type Revision = { number: number; min: number; schemaKnown: boolean };
type Chat = { id: string; source: string; messages: Message[]; phase: Phase; step: number; min: number; revision: number; revisions?: Revision[]; stop?: "quota" | "error" };
type Area = "nav" | "chat" | "solution";
const storageKey = "business-to-sql-visual-v1";
const initialSources = [demo, noSource];
const labels = { nav: "סביבת עבודה", chat: "שיחה", solution: "פתרון" };
const initial: Chat = { id: "first", source: demo.id, messages: [], phase: "idle", step: 0, min: 0, revision: 0 };
const reply = (chat: Chat, text: string): Chat => ({ ...chat, messages: [...chat.messages, { from: "advisor", text }] });
const promptOptions = [
  ["דירוג לקוחות לפי הכנסה", question, "קיבוץ, דירוג ותוצאה"],
  ["בחירת מדד להובלה", incomplete, "הבהרה במהלך השיחה"],
];

export default function Workspace() {
  const [chats, setChats] = useState([initial]);
  const [active, setActive] = useState(initial.id);
  const [sources, setSources] = useState(initialSources);
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const [area, setArea] = useState<Area>("chat");
  const [folded, setFolded] = useState({ nav: false, chat: false, solution: false });
  const [width, setWidth] = useState({ nav: 236, solution: 430 });
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState("filter");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [simulate, setSimulate] = useState<"quota" | "error" | undefined>();
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const messages = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const chat = chats.find(item => item.id === active) ?? initial;
  const source = sources.find(item => item.id === chat.source) ?? noSource;
  const schemaKnown = source.kind === demo.kind && Object.keys(demo.tables).every(key => source.tables[key]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
        if (saved) {
          setChats(saved.chats.map((chat: Chat) => chat.phase === "loading" ? { ...chat, phase: "paused" } : chat));
          setActive(saved.active);
          setSources(saved.sources);
          setDark(saved.dark);
        }
      } catch { /* Local storage can be unavailable. */ }
      setReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready) try { localStorage.setItem(storageKey, JSON.stringify({ chats, active, sources, dark })); } catch { /* The current session remains usable. */ }
  }, [ready, chats, active, sources, dark]);

  useEffect(() => {
    if (sourceOpen || settings) modal.current?.showModal();
    else modal.current?.close();
  }, [sourceOpen, settings]);

  useEffect(() => { if (messages.current) messages.current.scrollTop = messages.current.scrollHeight; }, [chat.messages, chat.phase, area]);

  useEffect(() => {
    if (chat.phase !== "loading") return;
    const timer = window.setTimeout(() => {
      setChats(all => all.map(item => {
        if (item.id !== chat.id || item.phase !== "loading") return item;
        if (item.step === 2 && item.stop) {
          const phase = item.stop;
          return reply({ ...item, phase, stop: undefined }, phase === "quota"
            ? "מכסת ההדגמה נוצלה. שני שלבי הניתוח הראשונים נשמרו. אפשר לחדש מהשלב הבא."
            : "אירעה תקלה מדומה בניתוח התנאים. שני השלבים הראשונים נשמרו ואפשר לנסות שוב מנקודת ההמשך.");
        }
        if (item.step < 3) return { ...item, step: item.step + 1 };
        const result = solution(item.min);
        const text = result.output.length
          ? `בדוגמה התקבלו ${result.output.length} לקוחות מובילים. חיברתי את סכומי ההזמנות ששולמו לכל לקוח, החלתּי סף של ${item.min} ש״ח ודירגתי בתוך כל אזור. לקוחות עם אותו סכום חולקים את המקום הראשון.`
          : `בסף של ${item.min} ש״ח אין לקוחות זכאים בנתוני ההדגמה. אפשר להוריד את הסף ולבדוק שוב.`;
        return reply({ ...item, phase: "done", step: 4, revision: item.revision + 1, revisions: [...(item.revisions ?? []), { number: item.revision + 1, min: item.min, schemaKnown }] }, text);
      }));
    }, 420);
    return () => clearTimeout(timer);
  }, [chat.id, chat.phase, chat.step, schemaKnown]);

  function update(change: (chat: Chat) => Chat) {
    setChats(all => all.map(item => item.id === chat.id ? change(item) : item));
  }
  function startChat(id?: string) {
    if (id === chat.id) return;
    if (chat.phase === "loading") update(item => ({ ...item, phase: "paused", stop: undefined }));
    if (id) setActive(id);
    else {
      const next = { ...initial, id: crypto.randomUUID(), source: chat.source };
      setChats(all => [next, ...all]);
      setActive(next.id);
    }
    setDraft(""); setTab(0); setSelected("filter"); setArea("chat");
    setFolded(previous => ({ ...previous, chat: false }));
  }
  function closeModal() { setSourceOpen(false); setSettings(false); }
  function chooseSource(id: string) {
    if (id !== chat.source) {
      update(item => {
        if (item.phase === "idle") return { ...item, source: id };
        if (item.phase === "clarify") return { ...item, source: id };
        return reply({ ...item, source: id, step: 0, phase: "loading", stop: undefined }, "מקור הנתונים השתנה. אעדכן את הניתוח ואת הפתרון לפי המקור החדש.");
      });
      setTab(0);
    }
    closeModal();
  }
  function saveSource(source: Source) {
    setSources(all => all.some(item => item.id === source.id) ? all.map(item => item.id === source.id ? source : item) : [...all, source]);
  }
  function send(text: string) {
    const value = text.trim();
    if (!value || chat.phase === "loading") return;
    setDraft("");
    const turn: Chat = { ...chat, messages: [...chat.messages, { from: "user", text: value }] };
    const threshold = value.match(/(?:סף(?: הכנסה)?(?: של| ל)?|לפחות|מעל|מינימום)\s*([0-9][0-9,]*)/);
    const min = threshold ? Number(threshold[1].replaceAll(",", "")) + (threshold[0].startsWith("מעל") ? 1 : 0) : chat.min;
    const segment = solution(chat.min).segments.find(item => value.includes(item.title));
    if (chat.phase === "done" && !threshold && /איך|למה|חלופ|הסבר/.test(value)) {
      update(() => reply(turn, segment ? `${segment.why} ${segment.how} ${/חלופ/.test(value) ? segment.alternative : ""}`.trim() :
        "הסכום מחושב ברמת לקוח לפני הדירוג. כך מספר ההזמנות אינו קובע את המקום בדירוג. בלשונית החלטות אפשר להשוות לגישות אחרות."));
      return;
    }
    if (Number.isSafeInteger(min) && ((chat.phase === "clarify" && /הזמנ|הכנס/.test(value)) || (/מוביל/.test(value) && /הכנס|ששולמו/.test(value)) || (threshold && chat.revision > 0))) {
      update(() => ({ ...turn, phase: "loading", step: 0, min, stop: simulate }));
      setSimulate(undefined); setTab(0);
      return;
    }
    if (value.includes("מוביל") && !/הכנס|שולמו/.test(value)) {
      update(() => reply({ ...turn, phase: "clarify", step: 0 }, "לפי איזה מדד נגדיר לקוח מוביל? הדוגמה תומכת בדירוג לפי סכום הזמנות ששולמו."));
      setTab(0);
      return;
    }
    update(() => reply(turn, chat.phase === "done"
      ? "אפשר לשנות את סף ההכנסה, למשל ״קבע סף הכנסה של 450 ש״ח״, או לשאול איך עובד אחד מקטעי השאילתה."
      : "הדוגמה מכסה דירוג לקוחות לפי הכנסה מהזמנות ששולמו. אפשר להתחיל בשאלת הדוגמה או לנסח שאלה באותו נושא."));
  }
  function toggle(pane: Area) { setFolded(previous => ({ ...previous, [pane]: !previous[pane] })); }
  function openPane(pane: Area) { setArea(pane); setFolded(previous => ({ ...previous, [pane]: false })); }
  function resize(pane: "nav" | "solution", next: number) {
    setWidth(previous => {
      const other = pane === "nav" ? "solution" : "nav";
      const remaining = (root.current?.clientWidth ?? 1200) - (folded[other] ? 46 : previous[other]) - 315;
      const min = pane === "nav" ? 175 : 305;
      return { ...previous, [pane]: Math.max(min, Math.min(next, remaining, pane === "nav" ? 340 : 730)) };
    });
  }
  function resizePointer(pane: "nav" | "solution", event: PointerEvent<HTMLDivElement>) {
    if (folded[pane]) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const start = event.clientX;
    const initial = width[pane];
    handle.onpointermove = move => resize(pane, initial + (move.clientX - start) * (pane === "nav" ? -1 : 1));
    handle.onlostpointercapture = () => { handle.onpointermove = null; };
  }
  function resizeKey(pane: "nav" | "solution", event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    resize(pane, width[pane] + (event.key === "ArrowRight" ? 16 : -16) * (pane === "nav" ? -1 : 1));
  }
  function separator(pane: "nav" | "solution") {
    return <div className="separator" role="separator" tabIndex={folded[pane] ? -1 : 0}
      aria-orientation="vertical" aria-label={`שינוי רוחב ${labels[pane]}`}
      aria-valuemin={pane === "nav" ? 175 : 305} aria-valuemax={pane === "nav" ? 340 : 730} aria-valuenow={width[pane]}
      onPointerDown={event => resizePointer(pane, event)} onKeyDown={event => resizeKey(pane, event)} />;
  }
  function collapsed(pane: Area) { return <button className="collapsed" aria-expanded={false} onClick={() => toggle(pane)}>פתיחת {labels[pane]}</button>; }
  function submit(event: FormEvent) { event.preventDefault(); send(draft); }
  const recoverable = chat.phase === "paused" || chat.phase === "quota" || chat.phase === "error";
  const stale = chat.revision > 0 && chat.phase !== "done";

  return <div ref={root} className="prototype" dir="rtl" data-theme={dark ? "dark" : "light"}>
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">⌁</span><div><b>משאלה עסקית ל־SQL</b><small>סביבת עבודה לאנליסטים</small></div></div>
      <div className="top-actions"><span className="demo-pill"><span aria-hidden="true" />נתוני הדגמה בלבד</span><button className="icon" aria-label={dark ? "מעבר לערכה בהירה" : "מעבר לערכה כהה"} onClick={() => setDark(!dark)}>{dark ? "☀" : "☾"}</button></div>
    </header>
    <nav className="mobile-nav" aria-label="אזורי עבודה">{(Object.keys(labels) as Area[]).map(pane => <button key={pane} aria-pressed={pane === area} onClick={() => openPane(pane)}>{labels[pane]}</button>)}</nav>
    <div className="workgrid" data-area={area} style={{ "--nav": (folded.nav ? 44 : width.nav) + "px", "--solution": (folded.solution ? 44 : width.solution) + "px", "--chat": folded.chat ? "44px" : "minmax(0, 1fr)" } as CSSProperties}>
      <aside className="pane nav-pane" data-folded={folded.nav} aria-label="סביבת עבודה">{folded.nav ? collapsed("nav") : <>
        <header className="panel-head"><h2>סביבת עבודה</h2><button aria-label="כיווץ סרגל הצד" aria-expanded={!folded.nav} onClick={() => toggle("nav")}>⇥</button></header>
        <button className="primary new-chat" onClick={() => startChat()}>＋ שיחה חדשה</button>
        <nav className="side-actions" aria-label="ניהול"><button onClick={() => setSourceOpen(true)}><span aria-hidden="true">▤</span> מקורות נתונים</button><button onClick={() => setSettings(true)}><span aria-hidden="true">⚙</span> הגדרות</button></nav>
        <section className="history"><h3>שיחות אחרונות</h3>{chats.filter(item => item.messages.length || item.id === active).map(item =>
          <button key={item.id} aria-current={item.id === active ? "page" : undefined} onClick={() => startChat(item.id)}><span aria-hidden="true">◫</span><span>{item.messages[0]?.text ?? "שיחה חדשה"}</span></button>)}</section>
        <footer className="side-footer"><span className="tag">אב־טיפוס חזותי</span><small>חיבורי AI ומסדי נתונים כבויים</small></footer>
      </>}</aside>
      {separator("nav")}
      <main className="pane chat-pane" data-folded={folded.chat}>{folded.chat ? collapsed("chat") : <>
        <header className="panel-head"><div><h2>{chat.messages.length ? "שיחה עסקית" : "שיחה חדשה"}</h2><small>{source.name}</small></div><div className="chips"><button onClick={() => setSourceOpen(true)}>בחירת מקור</button><button aria-label="כיווץ השיחה" aria-expanded={!folded.chat} onClick={() => toggle("chat")}>⇥</button></div></header>
        <div className="chat-scroll" ref={messages}>
          {!chat.messages.length ? <section className="welcome">
            <span className="welcome-mark" aria-hidden="true">⌁</span>
            <h1>מה תרצו להבין מהנתונים?</h1>
            <p>התחילו בשאלה עסקית. נפרק יחד את הדרישה, נבנה שאילתה ונראה איך היא עובדת.</p>
            <div className="suggestions">{promptOptions.map(([title, text, description]) =>
              <button key={title} onClick={() => { setDraft(text); input.current?.focus(); }}><span aria-hidden="true">↗</span><b>{title}</b><small>{description}</small></button>)}</div>
            <button className="text-button" onClick={() => setSourceOpen(true)}>עיון בסכימת המקור</button>
          </section> : <div className="transcript" role="log" aria-label="הודעות השיחה">
            {chat.messages.map((message, index) => <article key={index} className={`message ${message.from}`}><small>{message.from === "user" ? "השאלה שלך" : "היועץ · הדגמה"}</small><p>{message.text}</p></article>)}
            {chat.phase === "clarify" && <div className="chips"><button onClick={() => send("לפי הכנסה מהזמנות ששולמו")}>הכנסה מהזמנות ששולמו</button></div>}
            {chat.phase === "loading" && <div className="notice" role="status"><span className="spinner" aria-hidden="true" /> הניתוח מתבצע בהדגמה <button onClick={() => update(item => reply({ ...item, phase: "paused", stop: undefined }, "הניתוח הושהה. אפשר לחדש אותו מהשלב הזמין."))}>השהיה</button></div>}
            {recoverable && <div className={`notice ${chat.phase === "error" ? "danger" : "warn"}`} role="status">
              <b>{chat.phase === "quota" ? "חריגה ממכסה בהדגמה" : chat.phase === "error" ? "תקלה בהדגמה" : "הניתוח הושהה"}</b>
              <button onClick={() => update(item => ({ ...item, phase: "loading", stop: undefined }))}>{chat.step ? "חידוש מהשלב הבא" : "התחלת הניתוח מחדש"}</button>
              <details><summary>פרטים טכניים</summary><p>נקודת המשך מקומית אחרי {chat.step} שלבים שהושלמו.</p></details>
            </div>}
            {chat.phase === "done" && <div className="chips"><button onClick={() => { openPane("solution"); setTab(2); }}>פתיחת השאילתה</button><button onClick={() => send("קבע סף הכנסה של 450 ש״ח")}>עדכון לסף 450 ש״ח</button><button onClick={() => send("קבע סף הכנסה של 0 ש״ח")}>איפוס סף ההכנסה</button></div>}
          </div>}
        </div>
        <form className="composer" onSubmit={submit}>
          <label htmlFor="prototype-message">{chat.messages.length ? "הודעה ליועץ" : "השאלה העסקית שלך"}</label>
          <textarea ref={input} id="prototype-message" value={draft} onChange={event => setDraft(event.target.value)} placeholder="לדוגמה, מי הלקוחות המובילים בכל אזור?" onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(draft); } }} />
          <div className="split"><button type="button" onClick={() => setSourceOpen(true)}>▤ {source.name}</button><button className="primary" disabled={!draft.trim() || chat.phase === "loading"}>שליחה ↑</button></div>
        </form>
      </>}</main>
      {separator("solution")}
      <aside className="pane solution-pane" data-folded={folded.solution} aria-label="מרחב הפתרון">{folded.solution ? collapsed("solution") :
        <Inspector key={chat.id} phase={chat.phase} step={chat.step} min={chat.min} schemaKnown={schemaKnown} revision={chat.revision} revisions={chat.revisions ?? []} stale={stale}
          tab={tab} setTab={setTab} selected={selected} setSelected={setSelected} ask={text => { openPane("chat"); send(text); }} collapse={() => toggle("solution")} expanded={!folded.solution} />}
      </aside>
    </div>
    <dialog ref={modal} onClose={closeModal} onCancel={closeModal} aria-label={sourceOpen ? "מקורות נתונים" : "הגדרות"}>
      {sourceOpen && <Sources sources={sources} active={source.id} choose={chooseSource} save={saveSource} close={closeModal} />}
      {settings && <><header className="panel-head"><h2>הגדרות</h2><button onClick={closeModal} autoFocus>סגירה</button></header><div className="modal-body">
        <label className="check"><input type="checkbox" checked={dark} onChange={event => setDark(event.target.checked)} /> ערכה כהה</label>
        <label className="field">מצב בהפעלה הבאה<select value={simulate ?? ""} onChange={event => setSimulate(event.target.value === "quota" ? "quota" : event.target.value === "error" ? "error" : undefined)}><option value="">ניתוח רגיל</option><option value="quota">הדמיית חריגה ממכסה</option><option value="error">הדמיית תקלה</option></select></label>
        <p>ההגדרה חלה פעם אחת, בשאלה הנתמכת הבאה שתפעיל ניתוח.</p>
      </div></>}
    </dialog>
  </div>;
}
