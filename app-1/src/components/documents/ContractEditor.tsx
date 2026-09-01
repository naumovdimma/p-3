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

    // React must not receive `dangerouslySetInnerHTML` here. Updating innerHTML
    // on every controlled render destroys the browser selection, so the next
    // character is inserted at the beginning of the document. Only reconcile
    // when text really changed outside the editor (CRM refill, reset, opening).
    const currentText = element.innerText.replace(/\u00a0/g, ' ');
    if (currentText !== text || element.contentEditable !== String(editing)) {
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
    />
  );
}
