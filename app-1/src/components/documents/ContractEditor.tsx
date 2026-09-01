import { useEffect, useRef } from 'react';

interface ContractEditorProps {
  text: string;
  html: string;
  editing: boolean;
  onTextChange: (text: string) => void;
}

export function ContractEditor({ text, html, editing, onTextChange }: ContractEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;

    // Do not write HTML back after every keystroke: that replaces the browser's
    // selection and is what made the second character jump to the document start.
    if (element.innerText !== text || element.contentEditable !== String(editing)) {
      element.innerHTML = html;
    }
  }, [editing, html, text]);

  return (
    <div
      ref={editorRef}
      contentEditable={editing}
      suppressContentEditableWarning
      role="textbox"
      aria-label="Текст договора"
      aria-multiline="true"
      className="min-h-[520px] whitespace-pre-wrap text-[14px] leading-7 outline-none"
      onInput={(event) => onTextChange(event.currentTarget.innerText)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
