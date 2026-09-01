import { useEffect, useRef } from 'react';

interface ContractEditorProps {
  text: string;
  html: string;
  editing: boolean;
  onTextChange: (text: string) => void;
}

export function ContractEditor({ text, html, editing, onTextChange }: ContractEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastSyncedTextRef = useRef<string | null>(null);

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;

    // The editor is intentionally uncontrolled while the user is typing.
    // Replacing innerHTML during an input-driven parent render rebuilds mark
    // nodes and makes the browser lose its selection. Keep a separate commit
    // marker so only an external document change (open, refill, or reset)
    // reconciles the DOM.
    if (lastSyncedTextRef.current === null || lastSyncedTextRef.current !== text) {
      element.innerHTML = html;
      lastSyncedTextRef.current = text;
    }
    element.contentEditable = String(editing);
  }, [editing, html, text]);

  const handleInput = (event: React.FormEvent<HTMLDivElement>) => {
    const nextText = event.currentTarget.innerText.replace(/\u00a0/g, ' ');
    // Mark this DOM state as current before notifying the parent. The parent
    // render must not be mistaken for an external update.
    lastSyncedTextRef.current = nextText;
    onTextChange(nextText);
  };

  return (
    <div
      ref={editorRef}
      contentEditable={editing}
      suppressContentEditableWarning
      role="textbox"
      aria-label="Текст договора"
      aria-multiline="true"
      className="min-h-[520px] whitespace-pre-wrap text-[14px] leading-7 outline-none"
      onInput={handleInput}
    />
  );
}
