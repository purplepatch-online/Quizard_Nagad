"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Maximize2, Minus, Plus, X } from "lucide-react";

function inlineMarkdown(text) {
  return text.split(/(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [, label, href] = link;
      const safeHref = (href.startsWith("/") && !href.startsWith("//")) || /^https?:\/\//i.test(href);
      return safeHref
        ? <a key={index} href={href} target={href.startsWith("/") ? undefined : "_blank"} rel="noreferrer" className="font-semibold text-indigo-700 underline decoration-indigo-300 underline-offset-2">{label}</a>
        : <React.Fragment key={index}>{label}</React.Fragment>;
    }
    if (part.startsWith("`")) return <code key={index} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800">{part.slice(1, -1)}</code>;
    if (part.startsWith("**") || part.startsWith("__")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") || part.startsWith("_")) return <em key={index}>{part.slice(1, -1)}</em>;
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function splitTableRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function isTableDivider(line) {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

const MARKDOWN_LIST_STYLES = Object.freeze({
  ordered: { element: "ol", marker: "decimal" },
  unordered: { element: "ul", marker: "disc" },
});

const MARKDOWN_HEADING_STYLES = Object.freeze([
  "mb-3 text-xl font-extrabold text-slate-900",
  "mt-5 text-lg font-extrabold text-slate-900",
  "mt-5 text-base font-extrabold text-slate-900",
  "mt-4 text-sm font-bold text-slate-900",
  "mt-3 text-sm font-bold text-slate-900",
  "mt-3 text-sm font-semibold text-slate-900",
]);

function MermaidDiagram({ chart }) {
  const id = `mermaid-${useId().replace(/:/g, "")}`;
  const hostRef = useRef(null);
  const [svg, setSvg] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);

  const downloadFlowchart = () => {
    const rendered = hostRef.current?.querySelector("svg");
    if (!rendered) return;
    const exported = rendered.cloneNode(true);
    const viewBox = rendered.viewBox.baseVal;
    if (viewBox.width && viewBox.height) {
      exported.setAttribute("width", String(viewBox.width));
      exported.setAttribute("height", String(viewBox.height));
    }
    exported.style.maxWidth = "none";
    exported.style.backgroundColor = "white";
    const blob = new Blob([new XMLSerializer().serializeToString(exported)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "flowchart.svg";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  useEffect(() => {
    let active = true;
    import("mermaid").then(async ({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral", flowchart: { htmlLabels: true, curve: "basis", useMaxWidth: true } });
      const { svg } = await mermaid.render(id, chart);
      if (active) {
        setSvg(svg);
        if (hostRef.current) hostRef.current.innerHTML = svg;
      }
    }).catch(() => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [chart, id]);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setExpanded(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  return <>
    <div className="my-5 overflow-hidden rounded-2xl border border-violet-100 bg-white p-3 shadow-[0_8px_24px_-20px_rgba(76,29,149,0.45)]">
      {error ? <p className="text-sm text-slate-500">এই ফ্লোচার্টটি দেখানো যাচ্ছে না।</p> : <button type="button" onClick={() => { setZoom(1); setExpanded(true); }} aria-label="ফ্লোচার্ট বড় করে দেখুন" className="group relative block w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
        <span ref={hostRef} className="block [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full" />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-full border border-violet-100 bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-violet-800 opacity-90 shadow-sm transition group-hover:opacity-100"><Maximize2 size={13} /> বড় করে দেখুন</span>
      </button>}
    </div>
    {expanded && createPortal(
      <div className="fixed inset-0 z-[10000] flex flex-col bg-slate-950/95 p-3 text-white backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label="ফ্লোচার্ট বড় করে দেখুন" onClick={() => setExpanded(false)}>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 pb-3" onClick={(event) => event.stopPropagation()}>
          <p className="text-sm font-bold">ফ্লোচার্ট</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={downloadFlowchart} disabled={!svg} aria-label="ফ্লোচার্ট ডাউনলোড করুন" title="ফ্লোচার্ট ডাউনলোড করুন (SVG)" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white/10 px-3 hover:bg-white/20 disabled:opacity-50"><Download size={18} /><span className="hidden text-xs font-bold sm:inline">ডাউনলোড</span></button>
            <button type="button" onClick={() => setZoom((value) => Math.max(0.75, +(value - 0.25).toFixed(2)))} aria-label="ছোট করুন" className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20"><Minus size={18} /></button>
            <span className="min-w-12 text-center text-xs font-bold tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((value) => Math.min(3, +(value + 0.25).toFixed(2)))} aria-label="বড় করুন" className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20"><Plus size={18} /></button>
            <button type="button" onClick={() => setExpanded(false)} aria-label="বন্ধ করুন" className="ml-1 grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20"><X size={19} /></button>
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl flex-1 overflow-auto rounded-2xl bg-white p-4 text-slate-800 sm:p-6" onClick={(event) => event.stopPropagation()}>
          <div className="min-h-full [&_svg]:!h-auto [&_svg]:!w-full [&_svg]:!max-w-none" style={{ width: `${zoom * 100}%` }} dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
        </div>
        <p className="mx-auto w-full max-w-6xl pt-2 text-center text-[11px] text-white/60">জুম করতে + / − চাপুন, বড় চার্ট দেখতে স্ক্রল করুন</p>
      </div>,
      document.body
    )}
  </>;
}

export default function MarkdownInstructions({ content, className = "" }) {
  if (!content || typeof content !== "string") return null;
  const typographyClassName = className || "text-sm leading-7";

  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let list = [];
  let listType = null;

  const flushList = () => {
    if (!list.length) return;
    const listStyle = MARKDOWN_LIST_STYLES[listType] || MARKDOWN_LIST_STYLES.unordered;
    const List = listStyle.element;
    blocks.push(<List key={`list-${blocks.length}`} style={{ listStyleType: listStyle.marker, listStylePosition: "outside", paddingInlineStart: "1.5rem" }} className={`my-3 space-y-2 ${listStyle.marker === "decimal" ? "list-decimal" : "list-disc"} marker:text-indigo-500`}>{list.map((item, index) => <li key={index}>{inlineMarkdown(item)}</li>)}</List>);
    list = [];
    listType = null;
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const value = line.trim();
    const unordered = value.match(/^[-*+•▪◦]\s+(.+)/);
    const ordered = value.match(/^\d+[.)]\s+(.+)/);
    const quote = value.match(/^>\s?(.*)$/);

    if (!value) {
      flushList();
      index += 1;
      continue;
    }

    const fence = value.match(/^```\s*([\w-]*)\s*$/);
    if (fence) {
      flushList();
      const language = fence[1].toLowerCase();
      const codeLines = [];
      index += 1;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) codeLines.push(lines[index++]);
      if (index < lines.length) index += 1;
      const code = codeLines.join("\n");
      if (language === "mermaid") blocks.push(<MermaidDiagram key={`mermaid-${index}`} chart={code} />);
      else blocks.push(<pre key={`code-${index}`} className="my-4 overflow-x-auto rounded-2xl bg-slate-900 p-4 text-xs leading-6 text-slate-100"><code>{code}</code></pre>);
      continue;
    }

    if (index + 1 < lines.length && value.includes("|") && isTableDivider(lines[index + 1])) {
      flushList();
      const headers = splitTableRow(line);
      const alignments = splitTableRow(lines[index + 1]).map((cell) => cell.startsWith(":") ? (cell.endsWith(":") ? "center" : "left") : (cell.endsWith(":") ? "right" : "left"));
      const rows = [];
      index += 2;
      while (index < lines.length && lines[index].trim().includes("|") && lines[index].trim()) rows.push(splitTableRow(lines[index++]));
      blocks.push(<div key={`table-${index}`} className="my-5 w-full overflow-x-auto rounded-2xl border border-violet-100 bg-white shadow-[0_8px_24px_-20px_rgba(76,29,149,0.45)]">
        <table className="w-full min-w-[560px] border-collapse text-left text-xs leading-6 sm:text-sm">
          <thead className="bg-violet-50 text-slate-900"><tr>{headers.map((cell, cellIndex) => <th key={cellIndex} scope="col" style={{ textAlign: alignments[cellIndex] || "left" }} className="border-b border-violet-100 px-4 py-3 font-extrabold">{inlineMarkdown(cell)}</th>)}</tr></thead>
          <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex} className={rowIndex % 2 ? "bg-violet-50/35" : "bg-white"}>{headers.map((_, cellIndex) => <td key={cellIndex} style={{ textAlign: alignments[cellIndex] || "left" }} className="border-b border-slate-100 px-4 py-3 align-top last:border-b-0">{inlineMarkdown(row[cellIndex] || "")}</td>)}</tr>)}</tbody>
        </table>
      </div>);
      continue;
    }

    const heading = value.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushList();
      const level = heading[1].length;
      const Heading = `h${level}`;
      blocks.push(<Heading key={index} className={MARKDOWN_HEADING_STYLES[level - 1]}>{inlineMarkdown(heading[2])}</Heading>);
      index += 1;
      continue;
    }

    if (/^(---+|\*\*\*+|___+)$/.test(value)) {
      flushList();
      blocks.push(<hr key={index} className="my-5 border-slate-200" />);
      index += 1;
      continue;
    }
    if (quote) {
      flushList();
      blocks.push(<blockquote key={index} className="my-4 rounded-r-xl border-l-4 border-violet-300 bg-violet-50/70 px-4 py-2 italic text-slate-700">{inlineMarkdown(quote[1])}</blockquote>);
      index += 1;
      continue;
    }
    if (unordered || ordered) {
      const currentType = ordered ? "ordered" : "unordered";
      if (listType && listType !== currentType) flushList();
      listType = currentType;
      list.push((ordered || unordered)[1]);
      index += 1;
      continue;
    }

    flushList();
    blocks.push(<p key={index} className="my-2">{inlineMarkdown(value)}</p>);
    index += 1;
  }

  flushList();
  return <div className={`${typographyClassName} text-slate-700`}>{blocks}</div>;
}
