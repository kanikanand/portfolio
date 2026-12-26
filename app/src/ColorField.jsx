import { useEffect, useState } from "react";

// A colour picker with a hex field. Typing only applies once it is a full
// six-digit colour, and an unfinished value is dropped on blur.
export default function ColorField({ label, value, onChange }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  const type = (input) => {
    setText(input);
    const match = input.trim().match(/^#?([0-9a-f]{6})$/i);
    if (match) onChange("#" + match[1].toLowerCase());
  };

  return (
    <div className="color">
      <span>{label}</span>
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <input type="text" aria-label={`${label} hex`} value={text} maxLength={9} spellCheck={false}
        onChange={(e) => type(e.target.value)} onBlur={() => setText(value)} />
    </div>
  );
}
