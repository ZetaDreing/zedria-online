// Clases de la mina en la página: elegir clase (en el gremio), el árbol de
// habilidades con sus tres ramas, la especialidad (según tus atributos) y la
// barra de habilidades que se usan con 1-4 (o tocando los botones).

import { useEffect, useState } from "react";
import {
  ARMOR_KIND,
  BAR_SLOTS,
  CLASSES,
  CLASS_BY_ID,
  CLASS_CHANGE_PRICE,
  CLASS_UNLOCK_LV,
  MOD_KEYS,
  MOD_NAME,
  NODE_BY_ID,
  SKILL_RESET_PRICE,
  SPEC_BY_ID,
  SPEC_UNLOCK,
  classLevel,
  classNextXp,
  classPrevXp,
  emptyProgress,
  KEY_REQ_PTS,
  MASTERY_REQ_PTS,
  TR_REQ_PTS,
  branchPoints,
  secretChecks,
  knownActives,
  lockReason,
  skillCd,
  skillOf,
  trOf,
  skillPoints,
  specsFor,
  type Buff,
  type ClassDef,
  type Mods,
  type Branch,
  type ClassProgress,
  type SkillNode,
} from "@/hotel/classes";
import { STATS, WEAPON_TYPES, levelOf } from "@/hotel/mining";
import { Shell } from "./Casino";
import { Tabs, useResult, type MineMe, type MineView } from "./Mine";
import { play } from "./sounds";

type Msg = Record<string, unknown> & { t: string };
const fmt = (n: number) => Math.round(n).toLocaleString("es-MX");
const modsText = (m: Mods) => MOD_KEYS.filter((k) => m[k]).map((k) => MOD_NAME[k](m[k] as number)).join(" · ");
const secs = (ms: number) => `${Math.round(ms / 100) / 10} s`;

interface Props {
  v: MineView | null;
  cur: string;
  send: (m: Record<string, unknown>) => void;
  onClose: () => void;
  buying: string | null;
  last: Msg | null;
  /** ¿Está en la entrada (donde está el gremio)? */
  atGuild: boolean;
}

export function ClassPanel({ v, cur, send, onClose, buying, last, atGuild }: Props) {
  const banner = useResult(last, cur);
  const me = v?.me;
  const cls = me?.cls ? CLASS_BY_ID[me.cls] : null;
  const [tab, setTab] = useState<"tree" | "class" | "spec">(cls ? "tree" : "class");
  useEffect(() => {
    if (!cls) setTab("class");
  }, [cls]);
  const pr = cls && me ? me.kx[cls.id] ?? emptyProgress() : null;
  const lv = pr ? classLevel(pr.xp) : 0;
  const pts = pr ? skillPoints(pr) : 0;
  const bar = (xp: number) => {
    const next = classNextXp(xp);
    const prev = classPrevXp(xp);
    return next ? Math.min(100, ((xp - prev) / (next - prev)) * 100) : 100;
  };
  return (
    <Shell title={cls ? `${cls.icon} ${cls.name}` : "⭐ Clases de aventurero"} sub={cls && pr ? `Nivel ${lv} de ${cls.name.toLowerCase()}${pts > 0 ? ` · ${pts} puntos de habilidad` : ""}` : "Elige cómo quieres pelear"} onClose={onClose} fixed wide banner={banner}>
      {cls && (
        <Tabs
          tabs={[
            ["tree", `🌳 Habilidades${pts > 0 ? ` (${pts})` : ""}`],
            ["spec", "🏅 Especialidad"],
            ["class", "⭐ Clases"],
          ]}
          tab={tab}
          set={setTab}
        />
      )}
      {me && cls && pr && tab === "tree" && (
        <>
          <div className="kl-head" style={{ "--kl": cls.col } as React.CSSProperties}>
            <span className="kl-icon">{cls.icon}</span>
            <div>
              <b>
                {cls.name} · nivel {lv}
              </b>
              <div className="mn-prog">
                <i style={{ width: `${bar(pr.xp)}%` }} />
              </div>
              <small>
                {cls.baseDesc} · {fmt(pr.xp)} de experiencia{classNextXp(pr.xp) ? ` (el siguiente nivel: ${fmt(classNextXp(pr.xp)!)})` : " · nivel máximo"}
              </small>
            </div>
          </div>
          <BuildSummary cls={cls} pr={pr} />
          <div className="kl-tree">
            {cls.branches.map((b) => (
              <BranchView key={b.id} b={b} cls={cls} pr={pr} pts={pts} me={me} send={send} />
            ))}
          </div>
          <BarEditor me={me} send={send} />
          {Object.keys(pr.sk).length > 0 && (
            <div className="cas-actions">
              <button type="button" className="cas-btn" disabled={!v?.online || buying !== null || !atGuild} onClick={() => send({ t: "mn-buy", item: "skills" })} title={atGuild ? "" : "Solo en la entrada de la mina"}>
                {buying === "skills" ? "Cobrando…" : `Repartir de nuevo las habilidades · ${fmt(SKILL_RESET_PRICE)} ${cur}`}
              </button>
            </div>
          )}
          <p className="cas-help">
            Cada nivel de clase te da un punto (30 en total) y una rama completa pide unos 16: no alcanza para todo, así que decide a qué le apuestas. Con {TR_REQ_PTS} puntos en una rama puedes <b>transformar</b> sus habilidades (una transformación por habilidad), con {MASTERY_REQ_PTS} se abre su <b>maestría</b> y con {KEY_REQ_PTS} haces su <b>juramento</b> (uno por rama, con ventaja y contra). Las habilidades se usan con las teclas 1-4 en los pisos de la mina.
          </p>
        </>
      )}
      {me && cls && pr && tab === "spec" && <SpecTab me={me} cls={cls} lv={lv} send={send} />}
      {me && tab === "class" && <ClassList me={me} atGuild={atGuild} send={send} buying={buying} cur={cur} online={!!v?.online} />}
    </Shell>
  );
}

/** Lo que hace única a tu versión de la clase: transformaciones y juramentos */
function BuildSummary({ cls, pr }: { cls: ClassDef; pr: ClassProgress }) {
  const trs = cls.branches.flatMap((b) => b.nodes.filter((n) => n.kind === "tr" && pr.sk[n.id]));
  const keys = cls.branches.flatMap((b) => b.nodes.filter((n) => n.kind === "key" && pr.sk[n.id]));
  const lean = cls.branches.map((b) => [b, branchPoints(b, pr)] as const).sort((a, b) => b[1] - a[1]);
  if (!lean[0][1]) return null;
  return (
    <div className="kl-build">
      <b>Tu estilo:</b> {lean.filter(([, n]) => n > 0).map(([b, n]) => `${b.name} ${n}`).join(" · ")}
      {trs.length > 0 && (
        <span>
          {" "}
          · {trs.map((n) => `${n.icon} ${n.name}`).join(", ")}
        </span>
      )}
      {keys.length > 0 && (
        <span className="kl-build__k">
          {" "}
          · Juramento: {keys.map((n) => `${n.icon} ${n.name}`).join(", ")}
        </span>
      )}
    </div>
  );
}

function BranchView({ b, cls, pr, pts, me, send }: { b: Branch; cls: ClassDef; pr: ClassProgress; pts: number; me: MineMe; send: (m: Record<string, unknown>) => void }) {
  const spent = branchPoints(b, pr);
  const base = b.nodes.filter((n) => n.kind === "base");
  const mastery = b.nodes.filter((n) => n.kind === "mastery");
  const keys = b.nodes.filter((n) => n.kind === "key");
  const card = (nd: SkillNode) => {
    const rank = pr.sk[nd.id] ?? 0;
    const why = rank >= nd.max ? null : lockReason(cls, pr, nd.id);
    return <NodeCard key={nd.id} nd={nd} rank={rank} lock={why} canUp={pts > 0 && rank < nd.max && !why} onUp={() => (play("click"), send({ t: "mn-learn", id: nd.id }))} me={me} pr={pr} send={send} />;
  };
  const tier = (need: number) => (spent >= need ? "is-open" : "");
  return (
    <div className="kl-branch">
      <h4>
        <span>
          {b.name} <em className="kl-bpts">{spent} pts</em>
        </span>
        <small>{b.desc}</small>
      </h4>
      {base.map(card)}
      {base
        .filter((n) => n.a)
        .map((sk) => {
          const trs = b.nodes.filter((n) => n.of === sk.id);
          if (!trs.length) return null;
          return (
            <div key={sk.id} className={`kl-tier ${tier(TR_REQ_PTS)}`}>
              <div className="kl-tier__h">
                Transformar {sk.icon} {sk.name} <small>elige una · {TR_REQ_PTS} pts</small>
              </div>
              {trs.map(card)}
            </div>
          );
        })}
      {mastery.length > 0 && (
        <div className={`kl-tier ${tier(MASTERY_REQ_PTS)}`}>
          <div className="kl-tier__h">
            Maestría <small>{MASTERY_REQ_PTS} pts</small>
          </div>
          {mastery.map(card)}
        </div>
      )}
      {keys.length > 0 && (
        <div className={`kl-tier is-key ${tier(KEY_REQ_PTS)}`}>
          <div className="kl-tier__h">
            Juramento <small>elige uno · {KEY_REQ_PTS} pts</small>
          </div>
          {keys.map(card)}
        </div>
      )}
    </div>
  );
}

function NodeCard({ nd, rank, lock, canUp, onUp, me, pr, send }: { nd: SkillNode; rank: number; lock: string | null; canUp: boolean; onUp: () => void; me: MineMe; pr: ClassProgress; send: (m: Record<string, unknown>) => void }) {
  const a = nd.a ? skillOf(nd.id, pr) ?? nd.a : null;
  const tr = nd.a ? trOf(nd.id, pr) : null;
  const bar = pr.bar;
  // Otra opción del mismo grupo ya elegida: esta queda descartada
  const out = !rank && !!lock && (lock.startsWith("Ya elegiste") || lock.startsWith("Ya hiciste"));
  const kindTag = nd.kind === "tr" ? <em className="is-tr">transformación</em> : nd.kind === "key" ? <em className="is-key">juramento</em> : nd.kind === "mastery" ? <em className="is-p">maestría</em> : a ? <em>habilidad</em> : <em className="is-p">pasiva</em>;
  const pros = nd.kind === "key" && nd.p ? MOD_KEYS.filter((k) => (nd.p![k] ?? 0) > 0) : [];
  const cons = nd.kind === "key" && nd.p ? MOD_KEYS.filter((k) => (nd.p![k] ?? 0) < 0) : [];
  return (
    <div className={`kl-node ${rank ? "is-on" : ""} ${lock && !rank ? "is-locked" : ""} ${out ? "is-out" : ""} ${a ? "is-active" : ""} is-${nd.kind ?? "base"}`}>
      <span className="kl-node__i">{tr?.icon ?? nd.icon}</span>
      <div className="kl-node__t">
        <b>
          {nd.name} {kindTag}
        </b>
        {nd.motto && <small className="kl-motto">«{nd.motto}»</small>}
        {nd.kind === "key" ? (
          <>
            {pros.map((k) => (
              <small key={k} className="kl-pro">
                ▲ {MOD_NAME[k](nd.p![k] as number)}
              </small>
            ))}
            {cons.map((k) => (
              <small key={k} className="kl-con">
                ▼ {MOD_NAME[k](nd.p![k] as number)}
              </small>
            ))}
          </>
        ) : (
          <small>{nd.desc}</small>
        )}
        {tr && <small className="kl-trnow">Transformada: {tr.icon} {tr.name}</small>}
        {a && (
          <small className="kl-cd">
            Espera {secs(skillCd(a, me.st.int ?? 0, 0))}
            {rank > 0 && (
              <span className="kl-slots">
                {" · barra: "}
                {Array.from({ length: BAR_SLOTS }, (_, i) => (
                  <button key={i} type="button" className={bar[i] === nd.id ? "is-on" : ""} onClick={() => (play("click"), send({ t: "mn-bar", slot: i, id: bar[i] === nd.id ? null : nd.id }))}>
                    {i + 1}
                  </button>
                ))}
              </span>
            )}
          </small>
        )}
        {lock && !rank && <small className="kl-lock">🔒 {lock}</small>}
      </div>
      <div className="kl-node__r">
        <span className="kl-pips">
          {Array.from({ length: nd.max }, (_, i) => (
            <i key={i} className={i < rank ? "is-on" : ""} />
          ))}
        </span>
        <button type="button" className="mn-stat__up" disabled={!canUp} onClick={onUp} aria-label={`Subir ${nd.name}`}>
          +
        </button>
      </div>
    </div>
  );
}

/** Las cuatro casillas de la barra (y quitar lo que hay en cada una) */
function BarEditor({ me, send }: { me: MineMe; send: (m: Record<string, unknown>) => void }) {
  const pr = me.cls ? me.kx[me.cls] : null;
  if (!pr) return null;
  const known = knownActives(me.cls, pr);
  return (
    <div className="kl-bar">
      <b>Tu barra</b>
      {Array.from({ length: BAR_SLOTS }, (_, i) => {
        const id = pr.bar[i];
        const nd = id ? NODE_BY_ID[id] : null;
        const tr = id ? trOf(id, pr) : null;
        return (
          <span key={i} className={`kl-bar__s ${nd ? "is-on" : ""}`}>
            <i>{i + 1}</i>
            {nd ? (
              <>
                {tr?.icon ?? nd.icon} {tr?.name ?? nd.name}
                <button type="button" onClick={() => send({ t: "mn-bar", slot: i, id: null })} aria-label="Quitar">
                  ✕
                </button>
              </>
            ) : (
              <small>vacía</small>
            )}
          </span>
        );
      })}
      {known.length === 0 && <small>Aprende una habilidad (las que dicen «habilidad») para ponerla aquí.</small>}
    </div>
  );
}

function SpecTab({ me, cls, lv, send }: { me: MineMe; cls: ClassDef; lv: number; send: (m: Record<string, unknown>) => void }) {
  const pr = me.kx[cls.id] ?? emptyProgress();
  const fits = specsFor(cls, me.st);
  const statName = (k: string) => STATS.find((s) => s.id === k)?.name.toLowerCase() ?? k;
  return (
    <div className="kl-specs">
      <p className="cas-help">
        {pr.spec
          ? "Ya tienes especialidad. Si repartes de nuevo tus habilidades, también se libera."
          : lv < SPEC_UNLOCK
            ? `Al llegar al nivel ${SPEC_UNLOCK} de ${cls.name.toLowerCase()} (vas en el ${lv}) te especializas. La que te toca depende de los atributos que más subiste.`
            : "¡Ya puedes especializarte! Te toca la que va con tus atributos."}
      </p>
      {cls.specs.map((s) => {
        const mine = pr.spec === s.id;
        const ok = fits.some((f) => f.id === s.id);
        const score = s.stats.reduce((t, k) => t + (me.st[k] ?? 0), 0);
        return (
          <div key={s.id} className={`kl-spec ${mine ? "is-on" : ""} ${ok ? "is-fit" : ""}`}>
            <span className="kl-spec__i">{s.icon}</span>
            <div>
              <b>{s.name}</b>
              <small>{s.desc}</small>
              <small>
                <b>Pasiva:</b> {modsText(s.p)}
              </small>
              <small>
                <b>
                  {s.ult.icon} {s.ult.name}:
                </b>{" "}
                {s.ult.desc} (espera {secs(s.ult.a!.cd)})
              </small>
              <small className="kl-stats">
                Va con: {s.stats.map(statName).join(" y ")} · tienes {score} puntos ahí
              </small>
            </div>
            {mine ? (
              <span className="fs-max">✓ Tuya</span>
            ) : (
              <button type="button" className="cas-btn is-main" disabled={!!pr.spec || lv < SPEC_UNLOCK || !ok} onClick={() => (play("click"), send({ t: "mn-spec", id: s.id }))}>
                {ok ? "Especializarme" : "No va contigo"}
              </button>
            )}
          </div>
        );
      })}
      {cls.secret && <SecretCard s={cls.secret} me={me} pr={pr} lv={lv} send={send} />}
    </div>
  );
}

/** La especialidad secreta: solo una pista hasta que la descubres */
function SecretCard({ s, me, pr, lv, send }: { s: NonNullable<ClassDef["secret"]>; me: MineMe; pr: ClassProgress; lv: number; send: (m: Record<string, unknown>) => void }) {
  const checks = secretChecks(s, { st: me.st, kills: me.kills ?? {}, deaths: me.deaths ?? 0, deepest: me.deepest ?? 0, sk: pr.sk });
  const done = checks.filter(Boolean).length;
  const found = checks.length > 0 && done === checks.length;
  const mine = pr.spec === s.id;
  if (!found && !mine)
    return (
      <div className="kl-spec is-secret">
        <span className="kl-spec__i">❔</span>
        <div>
          <b>??? · Especialidad secreta</b>
          <small className="kl-motto">«{s.req?.hint}»</small>
          <small className="kl-stats">
            Pistas cumplidas: {done} de {checks.length}
          </small>
        </div>
        <span className="fs-max">🔒</span>
      </div>
    );
  return (
    <div className={`kl-spec is-secret is-found ${mine ? "is-on" : ""}`}>
      <span className="kl-spec__i">{s.icon}</span>
      <div>
        <b>
          {s.name} <em className="kl-secret-tag">secreta</em>
        </b>
        <small>{s.desc}</small>
        <small>
          <b>Pasiva:</b> {modsText(s.p)}
        </small>
        <small>
          <b>
            {s.ult.icon} {s.ult.name}:
          </b>{" "}
          {s.ult.desc} (espera {secs(s.ult.a!.cd)})
        </small>
        <small className="kl-stats">¡La descubriste! No depende de tus atributos.</small>
      </div>
      {mine ? (
        <span className="fs-max">✓ Tuya</span>
      ) : (
        <button type="button" className="cas-btn is-main" disabled={!!pr.spec || lv < SPEC_UNLOCK} onClick={() => (play("click"), send({ t: "mn-spec", id: s.id }))}>
          Despertarla
        </button>
      )}
    </div>
  );
}

function ClassList({ me, atGuild, send, buying, cur, online }: { me: MineMe; atGuild: boolean; send: (m: Record<string, unknown>) => void; buying: string | null; cur: string; online: boolean }) {
  const lvOk = levelOf(me.cxp) >= CLASS_UNLOCK_LV;
  return (
    <>
      <p className="cas-help">
        {!lvOk
          ? `Llega a nivel ${CLASS_UNLOCK_LV} de combate para elegir clase (vas en el ${levelOf(me.cxp)}).`
          : !atGuild
            ? "La clase se elige en el gremio, en la entrada de la mina."
            : me.cls
              ? `Cambiar de clase cuesta ${fmt(CLASS_CHANGE_PRICE)} ${cur}. Lo que llevabas en cada clase se guarda.`
              : "La primera clase es gratis."}
      </p>
      <div className="kl-classes">
        {CLASSES.map((c) => {
          const mine = me.cls === c.id;
          const lv = me.kx[c.id] ? classLevel(me.kx[c.id].xp) : 0;
          return (
            <div key={c.id} className={`kl-class ${mine ? "is-on" : ""}`} style={{ "--kl": c.col } as React.CSSProperties}>
              <span className="kl-class__i">{c.icon}</span>
              <div>
                <b>
                  {c.name} {lv ? <em>nivel {lv}</em> : null}
                </b>
                <small>{c.desc}</small>
                <small>
                  <b>Armas:</b> {c.weapons.map((w) => WEAPON_TYPES[w].name.toLowerCase()).join(", ")} · <b>{ARMOR_KIND[c.armor].name}</b>
                </small>
                <small>
                  <b>Pasiva:</b> {c.baseDesc}
                </small>
                <small>
                  <b>Ramas:</b> {c.branches.map((b) => b.name).join(", ")} · <b>Especialidades:</b> {c.specs.map((s) => s.name).join(" o ")}{c.secret ? " (y una secreta…)" : ""}
                </small>
                <small className="kl-stats">Le conviene: {c.stats.map((k) => STATS.find((s) => s.id === k)?.name.toLowerCase()).join(", ")}</small>
              </div>
              {mine ? (
                <span className="fs-max">✓ Tu clase</span>
              ) : (
                <button type="button" className="cas-btn is-main" disabled={!lvOk || !atGuild || buying !== null || (!!me.cls && !online)} onClick={() => (play("click"), send({ t: "mn-class", id: c.id }))}>
                  {buying === `class:${c.id}` ? "Cobrando…" : me.cls ? `Cambiar · ${fmt(CLASS_CHANGE_PRICE)}` : "Elegir"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** La barra de habilidades en la pantalla (teclas 1-4) con su espera y las mejoras activas */
export function SkillBar({ me, cdUntil, buffs, onCast }: { me: MineMe; cdUntil: Record<string, number>; buffs: Array<{ b: Buff; until: number }>; onCast: (slot: number) => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((k) => k + 1), 120);
    return () => window.clearInterval(id);
  }, []);
  const pr = me.cls ? me.kx[me.cls] : null;
  if (!pr) return null;
  const now = performance.now();
  const live = buffs.filter((x) => x.until > now);
  const BUFF_NAME: Partial<Record<keyof Buff, string>> = { atk: "⚔️", mag: "🔮", def: "🛡️", spd: "💨", crit: "💥", dodge: "🍃", dr: "🔰", leech: "🩸", regen: "❤️", stealth: "🌑", nextCrit: "🎯" };
  return (
    <div className="kl-hud">
      {live.length > 0 && (
        <div className="kl-buffs">
          {live.map((x, i) => (
            <span key={i} title="Mejora activa">
              {(Object.keys(x.b) as Array<keyof Buff>).filter((k) => x.b[k]).map((k) => BUFF_NAME[k]).join("")}
              <small>{Math.ceil((x.until - now) / 1000)}</small>
            </span>
          ))}
        </div>
      )}
      <div className="kl-skills">
        {Array.from({ length: BAR_SLOTS }, (_, i) => {
          const id = pr.bar[i];
          const nd = id ? NODE_BY_ID[id] : null;
          const until = id ? cdUntil[id] ?? 0 : 0;
          const left = Math.max(0, until - now);
          const fx = id ? skillOf(id, pr) : null;
          const tr = id ? trOf(id, pr) : null;
          const total = fx ? skillCd(fx, me.st.int ?? 0, 0) : 1;
          return (
            <button key={i} type="button" className={`kl-skill ${nd ? "" : "is-empty"} ${left > 0 ? "is-cd" : ""}`} disabled={!nd} onClick={() => onCast(i)} title={nd ? `${tr?.name ?? nd.name} (tecla ${i + 1}): ${tr?.desc ?? nd.desc}` : "Vacía: pon habilidades desde «Clase»"}>
              <span className="kl-skill__i">{tr?.icon ?? nd?.icon ?? ""}</span>
              <i className="kl-skill__k">{i + 1}</i>
              {left > 0 && (
                <>
                  <span className="kl-skill__cd" style={{ height: `${Math.min(100, (left / total) * 100)}%` }} />
                  <b className="kl-skill__t">{Math.ceil(left / 1000)}</b>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Nombre de la especialidad (para el HUD) */
export const specName = (id: string | null | undefined): string => (id ? SPEC_BY_ID[id]?.name ?? "" : "");
