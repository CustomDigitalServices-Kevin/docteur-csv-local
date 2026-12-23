import { useRef, useState } from "react";
import { useLocale } from "../i18n/context";
import { exampleFile } from "../ui/example";
import type { Doctor } from "../ui/useDoctor";

function Illustration() {
  return (
    <svg aria-hidden="true" width="104" height="84" viewBox="0 0 104 84" fill="none">
      <g stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">
        <rect x="11" y="12" rx="6" width="70" height="54" fill="white" />
        <path d="M11 26h70M11 40h70M11 53h55M33 26v40M57 26v40" />
        <circle cx="78" cy="58" r="20" fill="#c1f5d9" />
        <path strokeLinecap="round" d="M78 48v20M68 58h20" />
      </g>
    </svg>
  );
}

function Browse({ doctor }: { doctor: Doctor }) {
  const { t } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const { file, open } = doctor;
  return (
    <>
      <input
        type="file"
        ref={input}
        hidden
        data-testid="file"
        accept=".csv,.txt,.tsv,.tab"
        aria-label={t.browse}
        onChange={(event) => {
          const next = event.target.files?.[0];
          if (next) open(next);
          event.target.value = "";
        }}
      />
      <button
        className={file ? "" : "primary"}
        data-testid="browse"
        onClick={() => input.current?.click()}
      >
        {file ? t.newFile : t.browse}
      </button>
    </>
  );
}

export function Upload({ doctor }: { doctor: Doctor }) {
  const { t, language } = useLocale();
  const [drag, setDrag] = useState(false);
  const { file, open } = doctor;
  return (
    <section
      className={"upload" + (file ? " compact" : "") + (drag ? " drag" : "")}
      onDragOver={(event) => {
        event.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => {
        setDrag(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDrag(false);
        const next = event.dataTransfer.files[0];
        if (next) open(next);
      }}
    >
      {!file && <Illustration />}
      <div>
        <h2 data-testid="file-name">{file ? file.name : t.drop}</h2>
        {!file && <p>{t.formats}</p>}
      </div>
      <Browse doctor={doctor} />
      {!file && (
        <button
          className="link"
          data-testid="example"
          onClick={() => {
            open(exampleFile(language));
          }}
        >
          {t.example}
        </button>
      )}
    </section>
  );
}
