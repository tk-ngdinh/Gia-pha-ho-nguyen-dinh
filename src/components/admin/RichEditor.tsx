// Ô soạn nội dung kiểu Word cho mục Tin tức (chủ dự án chốt sau M7): phông (mặc định Times New
// Roman), cỡ chữ, đậm/nghiêng/gạch chân/gạch ngang, IN HOA, màu chữ, căn lề, tiêu đề mục, danh
// sách, trích dẫn, bảng, link; chèn ảnh, video (MP4 hoặc link YouTube/Facebook), file PDF/Word/
// Excel (hiện thành khung xem trong bài). Kéo thả / dán file vào ô soạn cũng được.
// Nội dung gửi lên trong ô ẩn `name` (HTML); server lọc lại bằng src/lib/rich-html.ts.
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import { useEffect, useId, useRef, useState } from 'react';

import { POST_IMAGE_EDGE, POST_IMAGE_SMALL_EDGE } from '~/lib/image-upload';
import { POST_FILE_SPECS, postFileKindOf, type PostFileKind } from '~/lib/post-files';
import {
  DEFAULT_FONT_SIZE_PT,
  embedUrl,
  FONT_FAMILIES,
  FONT_SIZES_PT,
  formatBytes,
} from '~/lib/rich-html';

import {
  EmbedBlock,
  FileBlock,
  IMAGE_ALIGNS,
  type ImageAlign,
  RichImage,
  TextTransform,
  VideoBlock,
} from './editor-nodes';
import { docxPreview, pdfPreview, uploadPostFile, xlsxPreview } from './file-preview';
import { checkOriginal, postForm, resizeImage } from './resize-image';

interface Props {
  name: string;
  value?: string;
  label?: string;
}

const COLORS = [
  { label: 'Màu mặc định', value: '' },
  { label: 'Đỏ son', value: '#96261d' },
  { label: 'Nâu gỗ', value: '#5b3a29' },
  { label: 'Vàng đồng', value: '#87672d' },
  { label: 'Xanh ngọc', value: '#36574f' },
  { label: 'Xanh dương', value: '#1d4ed8' },
  { label: 'Đen', value: '#000000' },
] as const;

const BLOCK_STYLES = [
  { label: 'Đoạn văn', value: 'p' },
  { label: 'Tiêu đề lớn', value: '2' },
  { label: 'Tiêu đề vừa', value: '3' },
  { label: 'Tiêu đề nhỏ', value: '4' },
] as const;

const ACCEPT_FILES =
  'image/jpeg,image/png,image/webp,video/mp4,.mp4,.pdf,application/pdf,.docx,.xlsx';

const fontLabelOf = (css: string | undefined) => {
  if (!css) return '';
  const first = css
    .split(',')[0]!
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase();
  return FONT_FAMILIES.find((f) => f.label.toLowerCase() === first)?.label ?? '';
};

// ------------------------------------------------------------------ biểu tượng (SVG nhỏ)

const ICONS: Record<string, string> = {
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M10 5h8M6 19h8M14 5l-4 14',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  strike: 'M5 12h14M16 7a4 3 0 0 0-8 0c0 4 8 2 8 6a4 3 0 0 1-8 0',
  left: 'M4 6h16M4 10h10M4 14h16M4 18h10',
  center: 'M4 6h16M7 10h10M4 14h16M7 18h10',
  right: 'M4 6h16M10 10h10M4 14h16M10 18h10',
  justify: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  bullet: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  ordered: 'M10 6h10M10 12h10M10 18h10M4 5h1v4M4 14.5a1.2 1.2 0 0 1 2 .9L4 18h2.2',
  quote: 'M6 17a3 3 0 0 1-3-3c0-4 2-7 5-8M15 17a3 3 0 0 1-3-3c0-4 2-7 5-8',
  hr: 'M4 12h16',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  clear: 'M6 6l12 12M18 6 6 18',
};

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        d={ICONS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Btn({
  label,
  icon,
  text,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon?: string;
  text?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="soan-nut"
      aria-label={label}
      title={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {icon ? <Icon name={icon} /> : <span className="soan-nut-chu">{text}</span>}
    </button>
  );
}

// ------------------------------------------------------------------ hộp hỏi (thay prompt())

interface AskState {
  title: string;
  label: string;
  placeholder?: string;
  value?: string;
  hint?: string;
  extra?: { label: string; onClick: () => void };
  onOk: (value: string) => string | null;
}

function AskDialog({ ask, onClose }: { ask: AskState | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const uid = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ask && !d.open) {
      setValue(ask.value ?? '');
      setError('');
      d.showModal();
    } else if (!ask && d.open) d.close();
  }, [ask]);
  return (
    <dialog ref={ref} className="soan-hop" onClose={onClose} aria-labelledby={`${uid}-t`}>
      {ask && (
        <form
          method="dialog"
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const err = ask.onOk(value.trim());
            if (err) setError(err);
            else onClose();
          }}
        >
          <h2 id={`${uid}-t`} className="text-xl font-bold">
            {ask.title}
          </h2>
          <label className="adm-label">
            {ask.label}
            <input
              className="adm-input"
              value={value}
              placeholder={ask.placeholder}
              onChange={(e) => setValue(e.target.value)}
              autoFocus
            />
          </label>
          {ask.hint && <p className="adm-hint">{ask.hint}</p>}
          {error && (
            <p role="alert" className="font-semibold text-son">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary">
              Đồng ý
            </button>
            {ask.extra && (
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  onClose();
                  ask.extra!.onClick();
                }}
              >
                {ask.extra.label}
              </button>
            )}
            <button type="button" className="btn-outline" onClick={onClose}>
              Huỷ
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

// ------------------------------------------------------------------ trình soạn thảo

export default function RichEditor({ name, value = '', label = 'Nội dung' }: Props) {
  const uid = useId();
  const hidden = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<AskState | null>(null);
  const dirty = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const editor = useEditor({
    immediatelyRender: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: false,
        code: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          protocols: ['http', 'https', 'mailto', 'tel'],
          HTMLAttributes: { rel: 'noopener nofollow', target: '_blank' },
        },
      }),
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      TextTransform,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({
        placeholder: 'Gõ nội dung bài ở đây… (kéo thả ảnh, video, file vào đây cũng được)',
      }),
      RichImage,
      FileBlock,
      VideoBlock,
      EmbedBlock,
    ],
    content: value,
    editorProps: {
      attributes: {
        class: 'rich soan-o',
        'aria-label': label,
        'aria-multiline': 'true',
        role: 'textbox',
        'data-testid': 'o-soan',
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (moved || files.length === 0) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        enqueue(files, pos);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])];
        if (files.length === 0) return false;
        event.preventDefault();
        enqueue(files);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      dirty.current = true;
      if (hidden.current) hidden.current.value = ed.isEmpty ? '' : ed.getHTML();
    },
  });

  // Nhắc khi rời trang mà chưa lưu
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    const form = hidden.current?.form;
    const clear = () => (dirty.current = false);
    window.addEventListener('beforeunload', warn);
    form?.addEventListener('submit', clear);
    return () => {
      window.removeEventListener('beforeunload', warn);
      form?.removeEventListener('submit', clear);
    };
  }, []);

  const state = useEditorState({
    editor,
    selector: ({ editor: ed }: { editor: Editor | null }) => {
      if (!ed) return null;
      const ts = ed.getAttributes('textStyle') as {
        fontFamily?: string;
        fontSize?: string;
        color?: string;
        textTransform?: string;
      };
      const level = [2, 3, 4].find((l) => ed.isActive('heading', { level: l }));
      return {
        block: level ? String(level) : 'p',
        font: fontLabelOf(ts.fontFamily),
        size: ts.fontSize ? ts.fontSize.replace(/pt$/, '') : '',
        color: ts.color ?? '',
        upper: ts.textTransform === 'uppercase',
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        align: (['left', 'center', 'right', 'justify'] as const).find((a) =>
          ed.isActive({ textAlign: a }),
        ),
        bullet: ed.isActive('bulletList'),
        ordered: ed.isActive('orderedList'),
        quote: ed.isActive('blockquote'),
        link: ed.isActive('link'),
        table: ed.isActive('table'),
        image: ed.isActive('image'),
        imageAlign: (ed.getAttributes('image').align as ImageAlign | undefined) ?? 'anh-giua',
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
      };
    },
  });

  // ---------------------------------------------------------------- chèn file

  // Kéo thả/dán gọi từ cấu hình lúc tạo editor (closure lần render đầu) → đọc editor qua ref
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => {
    editorRef.current = editor;
    // Nội dung ban đầu (bài đang sửa) phải có trong ô ẩn ngay, kể cả khi chưa gõ gì — nếu không,
    // bấm Lưu sẽ gửi nội dung trống
    if (editor && hidden.current) hidden.current.value = editor.isEmpty ? '' : editor.getHTML();
  }, [editor]);
  /**
   * Chèn khối tại vị trí thả (hoặc con trỏ), rồi đưa con trỏ xuống SAU khối: nếu để khối đang được
   * chọn, lần chèn kế tiếp sẽ thay mất khối đó.
   */
  const insertAt = (content: Record<string, unknown>, pos?: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    const sel = ed.state.selection;
    const at =
      typeof pos === 'number'
        ? Math.min(pos, ed.state.doc.content.size)
        : sel instanceof NodeSelection
          ? sel.to
          : undefined;
    const chain = ed.chain().focus();
    (at === undefined ? chain.insertContent(content) : chain.insertContentAt(at, content))
      .command(({ tr }) => {
        if (tr.selection instanceof NodeSelection) {
          tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.to)));
        }
        return true;
      })
      .run();
  };

  async function handleFile(file: File, pos?: number) {
    if (file.type.startsWith('image/')) {
      const bad = checkOriginal(file);
      if (bad) throw new Error(bad);
      setStatus(`Đang tải ảnh "${file.name}"…`);
      const r = await resizeImage(file, POST_IMAGE_EDGE, POST_IMAGE_SMALL_EDGE);
      const data = new FormData();
      data.set('anh', r.main, `anh.${r.ext}`);
      data.set('anh_vua', r.medium ?? r.main, `anh-vua.${r.ext}`);
      const res = await postForm('/api/quan-tri/bai-viet/anh', data);
      if (!res.ok || typeof res.url !== 'string')
        throw new Error(res.message ?? 'Không tải được ảnh.');
      insertAt(
        { type: 'image', attrs: { src: res.url, width: res.width, height: res.height, alt: '' } },
        pos,
      );
      return;
    }
    const kind: PostFileKind | null = postFileKindOf(file.name);
    if (!kind) {
      if (/\.(doc|xls|ppt|pptx)$/i.test(file.name))
        throw new Error(
          `"${file.name}": định dạng cũ / chưa hỗ trợ. Hãy mở bằng Word/Excel và "Lưu thành" .docx hoặc .xlsx (hoặc xuất PDF).`,
        );
      throw new Error(
        `"${file.name}": chỉ chèn được ảnh, video MP4, PDF, Word (.docx), Excel (.xlsx).`,
      );
    }
    const spec = POST_FILE_SPECS[kind];
    if (file.size > spec.maxBytes)
      throw new Error(
        `"${file.name}": ${spec.label} quá lớn (tối đa ${formatBytes(spec.maxBytes)}).`,
      );

    if (kind === 'mp4') {
      setStatus(`Đang tải video "${file.name}" (${formatBytes(file.size)})… 0%`);
      const up = await uploadPostFile(file, kind, (p) =>
        setStatus(`Đang tải video "${file.name}" (${formatBytes(file.size)})… ${p}%`),
      );
      insertAt({ type: 'videoBlock', attrs: { src: up.url } }, pos);
      return;
    }
    // Đọc + chuyển bản xem TRƯỚC khi tải file gốc: file hỏng thì báo ngay, không tải thừa
    setStatus(`Đang đọc "${file.name}"…`);
    const inner =
      kind === 'xlsx'
        ? await xlsxPreview(file)
        : kind === 'docx'
          ? await docxPreview(file, setStatus)
          : await pdfPreview(file, setStatus);
    setStatus(`Đang tải file gốc "${file.name}"… 0%`);
    const up = await uploadPostFile(file, kind, (p) =>
      setStatus(`Đang tải file gốc "${file.name}"… ${p}%`),
    );
    insertAt(
      { type: 'fileBlock', attrs: { kind, key: up.key, name: up.name, size: up.size, inner } },
      pos,
    );
  }

  function enqueue(files: File[], pos?: number) {
    setError('');
    queue.current = queue.current.then(async () => {
      setBusy(true);
      let done = 0;
      for (const file of files) {
        try {
          await handleFile(file, pos);
          done++;
          pos = undefined; // các file sau chèn tiếp sau file trước
        } catch (e) {
          setError(e instanceof Error ? e.message : `Không chèn được "${file.name}".`);
        }
      }
      setBusy(false);
      setStatus(done ? `Đã chèn ${done} mục. Nhớ bấm "Lưu nháp" hoặc "Đăng bài".` : '');
    });
  }

  const openPicker = (kind: 'image' | 'video' | 'doc') => {
    const input = picker.current;
    if (!input) return;
    input.accept =
      kind === 'image'
        ? 'image/jpeg,image/png,image/webp'
        : kind === 'video'
          ? 'video/mp4,.mp4'
          : '.pdf,application/pdf,.docx,.xlsx';
    input.click();
  };

  // ---------------------------------------------------------------- lệnh

  if (!editor || !state) return null;
  const chain = () => editor.chain().focus();

  const setBlock = (v: string) => {
    if (v === 'p') chain().setParagraph().run();
    else
      chain()
        .setHeading({ level: Number(v) as 2 | 3 | 4 })
        .run();
  };
  const setFont = (labelValue: string) => {
    const f = FONT_FAMILIES.find((x) => x.label === labelValue);
    if (f) chain().setFontFamily(f.css).run();
    else chain().unsetFontFamily().run();
  };
  const setSize = (v: string) => {
    if (v) chain().setFontSize(`${v}pt`).run();
    else chain().unsetFontSize().run();
  };
  const setColor = (v: string) => {
    if (v) chain().setColor(v).run();
    else chain().unsetColor().run();
  };
  const toggleUpper = () =>
    chain()
      .setMark('textStyle', { textTransform: state.upper ? null : 'uppercase' })
      .removeEmptyTextStyle()
      .run();
  const setAlign = (a: 'left' | 'center' | 'right' | 'justify') =>
    state.align === a ? chain().unsetTextAlign().run() : chain().setTextAlign(a).run();

  const editLink = () => {
    const current = (editor.getAttributes('link').href as string | undefined) ?? '';
    setAsk({
      title: current ? 'Sửa link' : 'Chèn link',
      label: 'Địa chỉ trang web (bôi đen chữ trước khi chèn link)',
      placeholder: 'https://…',
      value: current,
      hint: 'Để trống rồi bấm Đồng ý để bỏ link.',
      onOk: (v) => {
        if (!v) {
          chain().extendMarkRange('link').unsetLink().run();
          return null;
        }
        const href = /^(https?:|mailto:|tel:|\/)/i.test(v) ? v : `https://${v}`;
        if (/^(javascript|data|vbscript):/i.test(href)) return 'Địa chỉ không hợp lệ.';
        if (editor.state.selection.empty && !state.link) {
          chain()
            .insertContent({ type: 'text', text: v, marks: [{ type: 'link', attrs: { href } }] })
            .run();
        } else chain().extendMarkRange('link').setLink({ href }).run();
        return null;
      },
    });
  };

  const insertVideo = () =>
    setAsk({
      title: 'Chèn video',
      label: 'Dán link video YouTube hoặc Facebook',
      placeholder: 'https://www.youtube.com/watch?v=…',
      hint: `Hoặc tải video MP4 từ máy (tối đa ${formatBytes(POST_FILE_SPECS.mp4.maxBytes)}).`,
      extra: { label: 'Chọn video MP4 từ máy…', onClick: () => openPicker('video') },
      onOk: (v) => {
        const e = embedUrl(v);
        if (!e)
          return 'Không nhận ra link. Dán link YouTube (youtube.com/watch?v=…, youtu.be/…) hoặc link video Facebook đầy đủ.';
        insertAt({ type: 'embedBlock', attrs: { src: e.src } });
        return null;
      },
    });

  return (
    <div className="soan flex flex-col gap-2">
      <span className="text-lg font-semibold" id={`${uid}-nhan`}>
        {label}
      </span>
      <div className="soan-thanh" role="toolbar" aria-label="Định dạng nội dung">
        <div className="soan-nhom">
          <select
            className="soan-chon"
            aria-label="Kiểu đoạn"
            title="Kiểu đoạn"
            value={state.block}
            onChange={(e) => setBlock(e.target.value)}
          >
            {BLOCK_STYLES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
          <select
            className="soan-chon"
            aria-label="Phông chữ"
            title="Phông chữ"
            value={state.font}
            onChange={(e) => setFont(e.target.value)}
          >
            <option value="">Times New Roman</option>
            {FONT_FAMILIES.slice(1).map((f) => (
              <option key={f.label} value={f.label} style={{ fontFamily: f.css }}>
                {f.label}
              </option>
            ))}
          </select>
          <select
            className="soan-chon soan-chon-co"
            aria-label="Cỡ chữ"
            title="Cỡ chữ"
            value={state.size}
            onChange={(e) => setSize(e.target.value)}
          >
            <option value="">Cỡ {DEFAULT_FONT_SIZE_PT}</option>
            {FONT_SIZES_PT.map((s) => (
              <option key={s} value={String(s)}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="soan-nhom">
          <Btn
            label="In đậm (Ctrl+B)"
            icon="bold"
            active={state.bold}
            onClick={() => chain().toggleBold().run()}
          />
          <Btn
            label="In nghiêng (Ctrl+I)"
            icon="italic"
            active={state.italic}
            onClick={() => chain().toggleItalic().run()}
          />
          <Btn
            label="Gạch chân (Ctrl+U)"
            icon="underline"
            active={state.underline}
            onClick={() => chain().toggleUnderline().run()}
          />
          <Btn
            label="Gạch ngang"
            icon="strike"
            active={state.strike}
            onClick={() => chain().toggleStrike().run()}
          />
          <Btn label="IN HOA" text="AA" active={state.upper} onClick={toggleUpper} />
          <select
            className="soan-chon"
            aria-label="Màu chữ"
            title="Màu chữ"
            value={COLORS.some((c) => c.value === state.color) ? state.color : ''}
            onChange={(e) => setColor(e.target.value)}
            style={{ color: state.color || undefined }}
          >
            {COLORS.map((c) => (
              <option key={c.label} value={c.value} style={{ color: c.value || undefined }}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="soan-nhom">
          <Btn
            label="Căn trái"
            icon="left"
            active={state.align === 'left'}
            onClick={() => setAlign('left')}
          />
          <Btn
            label="Căn giữa"
            icon="center"
            active={state.align === 'center'}
            onClick={() => setAlign('center')}
          />
          <Btn
            label="Căn phải"
            icon="right"
            active={state.align === 'right'}
            onClick={() => setAlign('right')}
          />
          <Btn
            label="Căn đều hai bên"
            icon="justify"
            active={state.align === 'justify'}
            onClick={() => setAlign('justify')}
          />
        </div>
        <div className="soan-nhom">
          <Btn
            label="Danh sách gạch đầu dòng"
            icon="bullet"
            active={state.bullet}
            onClick={() => chain().toggleBulletList().run()}
          />
          <Btn
            label="Danh sách đánh số"
            icon="ordered"
            active={state.ordered}
            onClick={() => chain().toggleOrderedList().run()}
          />
          <Btn
            label="Trích dẫn"
            icon="quote"
            active={state.quote}
            onClick={() => chain().toggleBlockquote().run()}
          />
          <Btn label="Đường kẻ ngang" icon="hr" onClick={() => chain().setHorizontalRule().run()} />
          <Btn label="Chèn / sửa link" icon="link" active={state.link} onClick={editLink} />
          <Btn
            label="Chèn bảng 3 × 3"
            icon="table"
            active={state.table}
            onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          />
          <Btn
            label="Xoá định dạng chữ"
            icon="clear"
            onClick={() => chain().unsetAllMarks().unsetTextAlign().run()}
          />
        </div>
        <div className="soan-nhom">
          <button
            type="button"
            className="soan-chen"
            disabled={busy}
            onClick={() => openPicker('image')}
          >
            <Icon name="image" /> Ảnh
          </button>
          <button type="button" className="soan-chen" disabled={busy} onClick={insertVideo}>
            <Icon name="video" /> Video
          </button>
          <button
            type="button"
            className="soan-chen"
            disabled={busy}
            onClick={() => openPicker('doc')}
          >
            <Icon name="file" /> File PDF / Word / Excel
          </button>
        </div>
        <div className="soan-nhom">
          <Btn
            label="Hoàn tác (Ctrl+Z)"
            icon="undo"
            disabled={!state.canUndo}
            onClick={() => chain().undo().run()}
          />
          <Btn
            label="Làm lại (Ctrl+Y)"
            icon="redo"
            disabled={!state.canRedo}
            onClick={() => chain().redo().run()}
          />
        </div>
        {state.image && (
          <div className="soan-nhom soan-phu" aria-label="Ảnh đang chọn">
            <span className="soan-phu-nhan">Ảnh:</span>
            {IMAGE_ALIGNS.map((a) => (
              <Btn
                key={a}
                label={
                  {
                    'anh-trai': 'Ảnh bên trái',
                    'anh-giua': 'Ảnh ở giữa',
                    'anh-phai': 'Ảnh bên phải',
                  }[a]
                }
                text={{ 'anh-trai': 'Trái', 'anh-giua': 'Giữa', 'anh-phai': 'Phải' }[a]}
                active={state.imageAlign === a}
                onClick={() => chain().updateAttributes('image', { align: a }).run()}
              />
            ))}
            <Btn
              label="Mô tả ảnh (cho người khiếm thị)"
              text="Mô tả"
              onClick={() =>
                setAsk({
                  title: 'Mô tả ảnh',
                  label: 'Ảnh chụp gì? (trình đọc màn hình sẽ đọc câu này)',
                  value: (editor.getAttributes('image').alt as string | undefined) ?? '',
                  onOk: (v) => {
                    chain()
                      .updateAttributes('image', { alt: v.slice(0, 300) })
                      .run();
                    return null;
                  },
                })
              }
            />
          </div>
        )}
        {state.table && (
          <div className="soan-nhom soan-phu" aria-label="Bảng đang chọn">
            <span className="soan-phu-nhan">Bảng:</span>
            <Btn
              label="Thêm hàng bên dưới"
              text="+ Hàng"
              onClick={() => chain().addRowAfter().run()}
            />
            <Btn
              label="Thêm cột bên phải"
              text="+ Cột"
              onClick={() => chain().addColumnAfter().run()}
            />
            <Btn
              label="Xoá hàng đang chọn"
              text="− Hàng"
              onClick={() => chain().deleteRow().run()}
            />
            <Btn
              label="Xoá cột đang chọn"
              text="− Cột"
              onClick={() => chain().deleteColumn().run()}
            />
            <Btn label="Gộp / tách ô" text="Gộp ô" onClick={() => chain().mergeOrSplit().run()} />
            <Btn label="Xoá cả bảng" text="Xoá bảng" onClick={() => chain().deleteTable().run()} />
          </div>
        )}
      </div>

      <EditorContent editor={editor} className="soan-khung" />
      {/* Không đặt defaultValue: với ô ẩn, React ghi lại defaultValue mỗi lần vẽ lại (vd. sau khi
          chèn file) và xoá mất nội dung đã đồng bộ */}
      <input ref={hidden} type="hidden" name={name} aria-labelledby={`${uid}-nhan`} />
      <input
        ref={picker}
        type="file"
        accept={ACCEPT_FILES}
        multiple
        hidden
        data-testid="chon-tep"
        onChange={(e) => {
          enqueue([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {(status || busy) && (
        <p role="status" className="text-wood" data-testid="trang-thai-soan">
          {status || 'Đang xử lý…'}
        </p>
      )}
      {error && (
        <p role="alert" className="font-semibold text-son">
          {error}
        </p>
      )}
      <p className="adm-hint">
        Kéo thả hoặc dán (Ctrl+V) ảnh, video MP4, file PDF / Word (.docx) / Excel (.xlsx) vào ô
        soạn. File Word, Excel, PDF hiện thành một khung xem ngay trong bài, kèm nút tải file gốc.
        Danh sách công đức: kéo file Excel vào (
        <a href="/quan-tri/mau-cong-duc.xlsx" className="underline">
          tải file Excel mẫu
        </a>
        ). Ảnh đầu tiên trong bài tự làm ảnh bìa. Xuống dòng không cách đoạn: Shift + Enter.
      </p>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}
