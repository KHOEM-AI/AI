import { useState } from "react";
import "./PastedCard.css";

type Props = {
  text: string;
  onRemove?: () => void; // in the composer
  preview?: boolean; // in a sent message: show the first line
};

export default function PastedCard({ text, onRemove, preview }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className={"pasted" + (open ? " pasted--open" : "")}>
      <button type="button" className="pasted__card" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="pasted__tag">TXT</span>
        {preview && !open && <span className="pasted__preview">{text.slice(0, 120).split("\n")[0]}</span>}
        <span className="pasted__name">Pasted text</span>
      </button>
      {onRemove && (
        <button type="button" className="pasted__remove" onClick={onRemove} aria-label="Remove pasted text">✕</button>
      )}
      {open && <div className="pasted__full">{text}</div>}
    </div>
  );
}
