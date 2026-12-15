// Nâng cấp form quản trị (không bắt buộc: thiếu JS form vẫn gửi được bình thường):
// - `form[data-ajax]`: gửi bằng fetch, lỗi hiện ngay trong form (không mất dữ liệu đã nhập),
//   cảnh báo cần xác nhận thì hiện nút "Vẫn lưu"; thành công thì chuyển tới `redirect`.
// - `[data-confirm]` trên form/nút: hỏi xác nhận trước khi gửi.

interface ApiResult {
  ok: boolean;
  message?: string;
  redirect?: string;
  warnings?: string[];
  needConfirm?: boolean;
}

function messageBox(form: HTMLFormElement): HTMLElement {
  let box = form.querySelector<HTMLElement>('[data-form-message]');
  if (!box) {
    box = document.createElement('div');
    box.dataset.formMessage = '';
    box.setAttribute('role', 'alert');
    box.className = 'mb-4 rounded-xl px-4 py-3 text-lg';
    form.insertBefore(box, form.firstChild);
  }
  return box;
}

function show(
  form: HTMLFormElement,
  kind: 'error' | 'warn',
  text: string,
  warnings: string[] = [],
) {
  const box = messageBox(form);
  box.className = `mb-4 rounded-xl px-4 py-3 text-lg ${kind === 'error' ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-950'}`;
  box.replaceChildren();
  const p = document.createElement('p');
  p.className = 'font-semibold';
  p.textContent = text;
  box.appendChild(p);
  if (warnings.length) {
    const ul = document.createElement('ul');
    ul.className = 'ml-6 list-disc';
    for (const w of warnings) {
      const li = document.createElement('li');
      li.textContent = w;
      ul.appendChild(li);
    }
    box.appendChild(ul);
  }
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  box.focus?.();
}

async function submitAjax(form: HTMLFormElement, submitter: HTMLElement | null, confirmed = false) {
  const data = new FormData(form, submitter as HTMLButtonElement | null);
  if (confirmed) data.set('xac_nhan', '1');
  const buttons = form.querySelectorAll<HTMLButtonElement>(
    'button[type=submit], button:not([type])',
  );
  buttons.forEach((b) => (b.disabled = true));
  try {
    const res = await fetch(form.action, {
      method: 'POST',
      body: data,
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    });
    const body = (await res.json().catch(() => ({ ok: false }))) as ApiResult;
    if (body.ok && body.redirect) {
      window.location.assign(body.redirect);
      return;
    }
    if (body.needConfirm) {
      show(form, 'warn', body.message ?? 'Xin kiểm tra lại:', body.warnings);
      const box = messageBox(form);
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn-primary mt-3';
      again.textContent = 'Vẫn lưu';
      again.addEventListener('click', () => void submitAjax(form, submitter, true));
      box.appendChild(again);
      return;
    }
    show(
      form,
      'error',
      body.message ??
        (res.status === 401
          ? 'Phiên đăng nhập đã hết, xin tải lại trang để đăng nhập lại.'
          : 'Chưa lưu được, xin thử lại.'),
    );
  } catch {
    show(
      form,
      'error',
      'Chưa gửi được: mất mạng hoặc phiên đăng nhập đã hết. Dữ liệu vẫn còn trong ô — mở trang quản trị ở tab mới để đăng nhập lại, rồi bấm lưu lần nữa.',
    );
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

document.addEventListener('submit', (event) => {
  const form = event.target as HTMLFormElement;
  const submitter = (event as SubmitEvent).submitter;
  const question = submitter?.dataset.confirm ?? form.dataset.confirm;
  if (question && !window.confirm(question)) {
    event.preventDefault();
    return;
  }
  if (form.hasAttribute('data-ajax')) {
    event.preventDefault();
    void submitAjax(form, submitter ?? null);
  }
});
