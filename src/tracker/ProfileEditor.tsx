import { useMemo, useState } from 'react';
import { SKILLS, type Category, type CustomSkill, type Profile } from '../engine';
import { btn } from '../components/ui';
import { DEFAULT_PROFILE } from '../storage/defaults';
import { customId, saveProfile, type AppData } from '../storage/storage';

const CATEGORY_ORDER: Category[] = [
  'Languages',
  'Java & Spring',
  'Frontend',
  'JS Tooling & Testing',
  'Backend & APIs',
  'Databases',
  'Cloud & DevOps',
  'Concepts & Practices',
  'Mobile',
  'Data & AI',
];

export default function ProfileEditor({ data, onSaved }: { data: AppData; onSaved: (d: AppData) => void }) {
  const [years, setYears] = useState(String(data.profile.years));
  const [skills, setSkills] = useState(() => new Set(data.profile.skills));
  const [safetyOn, setSafetyOn] = useState(data.profile.safetyCheck !== false);
  const [custom, setCustom] = useState<CustomSkill[]>(data.customSkills);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newAliases, setNewAliases] = useState('');
  const [newHave, setNewHave] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORY_ORDER.map((cat) => ({
      cat,
      skills: SKILLS.filter((s) => s.category === cat && (!q || s.name.toLowerCase().includes(q) || s.id.includes(q))),
    })).filter((g) => g.skills.length);
  }, [query]);

  const toggle = (id: string) =>
    setSkills((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const yearsNum = Number(years);
  const yearsValid = years.trim() !== '' && Number.isFinite(yearsNum) && yearsNum >= 0 && yearsNum <= 50;

  const dirty =
    String(data.profile.years) !== years ||
    (data.profile.safetyCheck !== false) !== safetyOn ||
    JSON.stringify([...data.profile.skills].sort()) !== JSON.stringify([...skills].sort()) ||
    JSON.stringify(data.customSkills) !== JSON.stringify(custom);

  function addCustom() {
    const name = newName.trim();
    if (!name) return;
    const id = customId(name);
    const aliases = newAliases
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    setCustom((prev) => [...prev.filter((c) => c.id !== id), { id, name, aliases }]);
    if (newHave) setSkills((prev) => new Set(prev).add(id));
    setNewName('');
    setNewAliases('');
  }

  function removeCustom(id: string) {
    setCustom((prev) => prev.filter((c) => c.id !== id));
    setSkills((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  async function save() {
    if (!yearsValid) return;
    setSaving(true);
    const validIds = new Set([...SKILLS.map((s) => s.id), ...custom.map((c) => c.id)]);
    const profile: Profile = { years: yearsNum, skills: [...skills].filter((s) => validIds.has(s)), safetyCheck: safetyOn };
    const jobs = await saveProfile(profile, custom);
    onSaved({ profile, customSkills: custom, jobs });
    setSaving(false);
    setMsg(`Saved · re-scored ${jobs.length} job${jobs.length === 1 ? '' : 's'} ✓`);
    setTimeout(() => setMsg(null), 3000);
  }

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <label className="flex items-center gap-2 text-sm font-medium">
          Years of experience
          <input
            type="number"
            min={0}
            max={50}
            step={0.5}
            className={`input w-20 ${yearsValid ? '' : '!border-red-500'}`}
            value={years}
            onChange={(e) => setYears(e.target.value)}
          />
        </label>
        <span className="text-sm text-slate-500">{skills.size} skills selected</span>
        <label
          className="flex cursor-pointer items-center gap-2 text-sm font-medium"
          title="Flags possible scam wording, off-platform contact, misleading salary, expired and ghost / reposted jobs. Rule-based, runs locally."
        >
          <input type="checkbox" checked={safetyOn} onChange={(e) => setSafetyOn(e.target.checked)} />
          Job Safety Check
        </label>
        <div className="ml-auto flex items-center gap-2">
          {msg && <span className="text-sm text-emerald-600 dark:text-emerald-400">{msg}</span>}
          <button
            className={btn.secondary}
            onClick={() => {
              if (confirm('Reset skills and years to the default profile? Custom skills are kept.')) {
                setYears(String(DEFAULT_PROFILE.years));
                setSkills(new Set(DEFAULT_PROFILE.skills));
              }
            }}
          >
            Reset to default
          </button>
          <button className={btn.primary} disabled={!dirty || !yearsValid || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save & re-score jobs'}
          </button>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">Custom skills</h2>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Add tools the dictionary doesn't know. Aliases are other spellings (comma separated). Custom skills are used in all future matching.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium">
            Name
            <input className="input mt-1 block w-48" placeholder="e.g. Keycloak" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustom()} />
          </label>
          <label className="text-xs font-medium">
            Aliases
            <input className="input mt-1 block w-72" placeholder="e.g. Red Hat SSO, RH-SSO" value={newAliases} onChange={(e) => setNewAliases(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustom()} />
          </label>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" checked={newHave} onChange={(e) => setNewHave(e.target.checked)} /> I have this skill
          </label>
          <button className={btn.secondary} onClick={addCustom} disabled={!newName.trim()}>
            + Add
          </button>
        </div>
        {custom.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {custom.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={skills.has(c.id)} onChange={() => toggle(c.id)} />
                  <span className="font-medium">{c.name}</span>
                </label>
                <span className="text-xs text-slate-500">{c.aliases.length ? `aka ${c.aliases.join(', ')}` : 'no aliases'}</span>
                <span className="text-xs text-slate-400">{skills.has(c.id) ? 'I have it' : 'tracking only'}</span>
                <button className="ml-auto text-xs text-red-600 hover:underline" onClick={() => removeCustom(c.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">My skills</h2>
          <input className="input w-64" placeholder="Search skills…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {grouped.map(({ cat, skills: list }) => {
            const selected = list.filter((s) => skills.has(s.id)).length;
            return (
              <fieldset key={cat}>
                <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {cat} <span className="font-normal">({selected}/{list.length})</span>
                </legend>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  {list.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-1.5 text-sm" title={s.tip}>
                      <input type="checkbox" checked={skills.has(s.id)} onChange={() => toggle(s.id)} />
                      <span className={skills.has(s.id) ? 'font-medium' : ''}>{s.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
          {grouped.length === 0 && <p className="text-sm text-slate-500">No skills match "{query}".</p>}
        </div>
      </section>
    </div>
  );
}
