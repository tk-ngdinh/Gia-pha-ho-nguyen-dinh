// Ô "Tra cứu phả đồ" ở trang chủ (góp ý mục 10): dùng lại nguyên SearchBox + cách so khớp của
// /pha-do. Island hydrate bằng `client:interaction` (chỉ khi người dùng chạm/gõ vào ô), lúc đó
// mới tải /pha-do.json — trang chủ không nạp thêm JS hay dữ liệu khi vừa mở.
// Chưa chọn gợi ý mà Enter / bấm "Tìm trên phả đồ" → form gửi như cũ sang /pha-do?q=…
import { useEffect, useState } from 'react';

import SearchBox from '~/components/tree/SearchBox';
import { fetchJson, takePrefetched } from '~/lib/client-interaction';
import {
  buildFamilyIndex,
  buildSearchIndex,
  type SearchEntry,
  type TreeData,
} from '~/lib/family-tree';

export const HOME_SEARCH_DATA_URL = '/pha-do.json';

export default function HomeSearch() {
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (takePrefetched<TreeData>(HOME_SEARCH_DATA_URL) ?? fetchJson<TreeData>(HOME_SEARCH_DATA_URL))
      .then((data) => {
        if (alive) setEntries(buildSearchIndex(buildFamilyIndex(data)));
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <SearchBox
      entries={entries ?? []}
      status={failed ? 'error' : entries ? 'ready' : 'loading'}
      submitOnEnter
      onPick={(id) => location.assign(`/pha-do?focus=${encodeURIComponent(id)}`)}
      inputId="home-q"
      name="q"
      label="Họ tên cần tìm"
      placeholder="Ví dụ: nguyen dinh an"
      maxLength={100}
      className="relative w-full sm:w-auto sm:flex-[1_1_20rem]"
      inputTestId="home-search-input"
    />
  );
}
