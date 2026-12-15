// Nhập ngày theo dương HOẶC âm; gõ đủ một bên thì tự quy đổi điền bên kia và hiện chữ để xác nhận.
// Server quy đổi và kiểm tra lại (src/lib/admin/person-form.ts).
import { useId, useState } from 'react';

import { formatLunarDate, formatSolarDate, lunarToSolar, solarToLunar } from '~/lib/lunar';

interface Props {
  label: string;
  solarName: string;
  lunarName: string;
  solarValue?: string;
  lunarValue?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

function parseSolar(v: string) {
  const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/) ?? null;
  if (!m) return null;
  const [d, mo, y] = [+m[1]!, +m[2]!, +m[3]!];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCDate() === d && dt.getUTCMonth() === mo - 1
    ? { day: d, month: mo, year: y }
    : null;
}

function parseLunar(v: string) {
  const s = v
    .trim()
    .toLowerCase()
    .replace(/\s*\(?\s*(tháng\s*)?nhuận\s*\)?/g, 'n');
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})(n?)[/.-](\d{4})$/);
  if (!m) return null;
  return { day: +m[1]!, month: +m[2]!, isLeap: m[3] === 'n', year: +m[4]! };
}

export default function DualDateField({
  label,
  solarName,
  lunarName,
  solarValue = '',
  lunarValue = '',
}: Props) {
  const uid = useId();
  const [solar, setSolar] = useState(solarValue);
  const [lunar, setLunar] = useState(lunarValue);
  const [note, setNote] = useState('');

  const onSolar = (v: string) => {
    setSolar(v);
    const s = parseSolar(v);
    if (s) {
      const l = solarToLunar(s);
      setLunar(`${l.day}/${l.month}${l.isLeap ? 'n' : ''}/${l.year}`);
      setNote(`Dương lịch ${formatSolarDate(s)} = âm lịch ${formatLunarDate(l)}.`);
    } else setNote('');
  };
  const onLunar = (v: string) => {
    setLunar(v);
    const l = parseLunar(v);
    if (!l) return setNote('');
    const s = lunarToSolar(l.year, l.month, l.day, l.isLeap);
    if (!s)
      return setNote('Ngày âm này không tồn tại (tháng thiếu hoặc năm không có tháng nhuận đó).');
    setSolar(`${pad(s.day)}/${pad(s.month)}/${s.year}`);
    setNote(`Âm lịch ${formatLunarDate({ ...l })} = dương lịch ${formatSolarDate(s)}.`);
  };

  return (
    <fieldset className="rounded-xl border-2 border-gold/40 p-4">
      <legend className="px-1 text-lg font-semibold">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="adm-label" htmlFor={`${uid}-s`}>
          Dương lịch
          <input
            id={`${uid}-s`}
            name={solarName}
            className="adm-input"
            inputMode="numeric"
            placeholder="dd/mm/yyyy, mm/yyyy hoặc yyyy"
            value={solar}
            onChange={(e) => onSolar(e.target.value)}
            aria-describedby={`${uid}-n`}
          />
        </label>
        <label className="adm-label" htmlFor={`${uid}-l`}>
          Âm lịch
          <input
            id={`${uid}-l`}
            name={lunarName}
            className="adm-input"
            placeholder="dd/mm/yyyy (nhuận: 12/7n/1945)"
            value={lunar}
            onChange={(e) => onLunar(e.target.value)}
            aria-describedby={`${uid}-n`}
          />
        </label>
      </div>
      <p id={`${uid}-n`} className="adm-hint mt-2" role="status" aria-live="polite">
        {note ||
          'Nhập một bên đủ ngày/tháng/năm, bên kia tự điền. Chỉ biết năm thì ghi năm ở ô dương lịch.'}
      </p>
    </fieldset>
  );
}
