// Khối tuỳ chỉnh của trình soạn thảo (TipTap): khung file Word/Excel/PDF, video tải lên, video
// YouTube/Facebook, ảnh có căn lề, thuộc tính "IN HOA". HTML các khối này sinh ra khớp danh sách
// cho phép của server (src/lib/rich-html.ts) và CSS `.rich` (src/styles/global.css).
import { type Editor, Extension, Node } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import Image from '@tiptap/extension-image';

import { mediaUrl } from '~/lib/media';
import type { PostFileKind } from '~/lib/post-files';

import { fileFigureHtml } from './file-preview';

type DocKind = Exclude<PostFileKind, 'mp4'>;

/** Vỏ hiển thị trong ô soạn: khối không sửa trực tiếp được + nút "Xoá khối" to, dễ bấm. */
function blockView(label: string, render: () => HTMLElement) {
  return ({
    editor,
    getPos,
    node,
  }: {
    editor: Editor;
    getPos: () => number | undefined;
    node: PmNode;
  }) => {
    const dom = document.createElement('div');
    dom.className = 'khoi-soan';
    dom.contentEditable = 'false';
    dom.dataset.khoi = node.type.name;
    const bar = document.createElement('div');
    bar.className = 'khoi-soan-thanh';
    const name = document.createElement('span');
    name.textContent = label;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'khoi-soan-xoa';
    remove.textContent = 'Xoá khối này';
    remove.addEventListener('click', () => {
      const pos = getPos();
      if (typeof pos !== 'number') return;
      editor
        .chain()
        .focus()
        .deleteRange({ from: pos, to: pos + node.nodeSize })
        .run();
    });
    bar.appendChild(name);
    bar.appendChild(remove);
    dom.appendChild(bar);
    dom.appendChild(render());
    return { dom };
  };
}

// ------------------------------------------------------------------ khung file

export const FileBlock = Node.create({
  name: 'fileBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      kind: { default: 'pdf' as DocKind },
      key: { default: '' },
      name: { default: '' },
      size: { default: 0 },
      inner: { default: '' },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'figure[data-tep]',
        getAttrs: (el) => ({
          kind: el.getAttribute('data-tep') ?? 'pdf',
          key: el.getAttribute('data-key') ?? '',
          name: el.getAttribute('data-ten') ?? '',
          size: Number(el.getAttribute('data-co') ?? 0) || 0,
          inner: el.querySelector('.tep-xem')?.innerHTML ?? '',
        }),
      },
    ];
  },
  renderHTML({ node }) {
    const a = node.attrs as {
      kind: DocKind;
      key: string;
      name: string;
      size: number;
      inner: string;
    };
    const wrap = document.createElement('div');
    wrap.innerHTML = fileFigureHtml({
      kind: a.kind,
      key: a.key,
      url: a.key ? mediaUrl(a.key) : '',
      name: a.name,
      size: a.size,
      inner: a.inner,
    });
    return wrap.firstElementChild as HTMLElement;
  },
  addNodeView() {
    return (props) => {
      const a = props.node.attrs as { kind: DocKind; name: string };
      const label =
        { xlsx: 'Khung Excel', docx: 'Khung Word', pdf: 'Khung PDF' }[a.kind] ?? 'Khung file';
      return blockView(label, () => {
        const wrap = document.createElement('div');
        wrap.innerHTML = fileFigureHtml({
          kind: props.node.attrs.kind,
          key: props.node.attrs.key,
          url: props.node.attrs.key ? mediaUrl(props.node.attrs.key) : '',
          name: props.node.attrs.name,
          size: props.node.attrs.size,
          inner: props.node.attrs.inner,
        });
        return wrap.firstElementChild as HTMLElement;
      })(props);
    };
  },
});

// ------------------------------------------------------------------ video tải lên

export const VideoBlock = Node.create({
  name: 'videoBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { src: { default: '' } };
  },
  parseHTML() {
    return [
      {
        tag: 'figure.video',
        getAttrs: (el) => ({ src: el.querySelector('video')?.getAttribute('src') ?? '' }),
      },
    ];
  },
  renderHTML({ node }) {
    return [
      'figure',
      { class: 'video' },
      [
        'video',
        { src: node.attrs.src as string, controls: '', preload: 'metadata', playsinline: '' },
      ],
    ];
  },
  addNodeView() {
    return (props) =>
      blockView('Video', () => {
        const fig = document.createElement('figure');
        fig.className = 'video';
        const v = document.createElement('video');
        v.src = props.node.attrs.src as string;
        v.controls = true;
        v.preload = 'metadata';
        v.playsInline = true;
        fig.appendChild(v);
        return fig;
      })(props);
  },
});

// ------------------------------------------------------------------ video YouTube / Facebook

export const EmbedBlock = Node.create({
  name: 'embedBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { src: { default: '' } };
  },
  parseHTML() {
    return [
      {
        tag: 'figure.nhung',
        getAttrs: (el) => ({ src: el.querySelector('iframe')?.getAttribute('src') ?? '' }),
      },
    ];
  },
  renderHTML({ node }) {
    return [
      'figure',
      { class: 'nhung' },
      [
        'div',
        { class: 'nhung-khung' },
        [
          'iframe',
          {
            src: node.attrs.src as string,
            title: 'Video',
            allow: 'encrypted-media; picture-in-picture; fullscreen',
            allowfullscreen: '',
            loading: 'lazy',
            referrerpolicy: 'strict-origin-when-cross-origin',
          },
        ],
      ],
    ];
  },
  addNodeView() {
    return (props) =>
      blockView('Video nhúng', () => {
        const fig = document.createElement('figure');
        fig.className = 'nhung';
        const box = document.createElement('div');
        box.className = 'nhung-khung';
        const f = document.createElement('iframe');
        f.src = props.node.attrs.src as string;
        f.title = 'Video';
        f.allow = 'encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        f.loading = 'lazy';
        box.appendChild(f);
        fig.appendChild(box);
        return fig;
      })(props);
  },
});

// ------------------------------------------------------------------ ảnh: căn trái / giữa / phải

export const IMAGE_ALIGNS = ['anh-trai', 'anh-giua', 'anh-phai'] as const;
export type ImageAlign = (typeof IMAGE_ALIGNS)[number];

export const RichImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: { default: null },
      height: { default: null },
      align: {
        default: 'anh-giua',
        parseHTML: (el) => IMAGE_ALIGNS.find((c) => el.classList.contains(c)) ?? 'anh-giua',
        renderHTML: (attrs) => ({ class: attrs.align as string }),
      },
    };
  },
}).configure({ inline: false, allowBase64: false });

// ------------------------------------------------------------------ IN HOA

/** text-transform: uppercase trên mark textStyle (chữ vẫn lưu nguyên dạng gõ, chỉ hiện in hoa). */
export const TextTransform = Extension.create({
  name: 'textTransform',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          textTransform: {
            default: null,
            parseHTML: (el) => (el.style.textTransform === 'uppercase' ? 'uppercase' : null),
            renderHTML: (attrs) =>
              attrs.textTransform
                ? { style: `text-transform: ${attrs.textTransform as string}` }
                : {},
          },
        },
      },
    ];
  },
});
