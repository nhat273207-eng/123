import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  formatVnd,
  MOOD_META,
  type CategoryRecord,
  type IngredientRecord,
  type MenuItemView,
  type MoodKey,
} from '../shared/types.ts';

interface MenuViewProps {
  categories: CategoryRecord[];
  items: MenuItemView[];
  ingredients: IngredientRecord[];
  canEdit: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function MenuView({
  categories,
  items,
  ingredients,
  canEdit,
  onRefresh,
  onNotify,
}: MenuViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [price, setPrice] = useState<number>(38000);
  const [emoji, setEmoji] = useState('☕');
  const [description, setDescription] = useState('');
  const [moodTags, setMoodTags] = useState<MoodKey[]>(['happy']);
  const [recipeIngId, setRecipeIngId] = useState<number>(ingredients[0]?.id ?? 1);
  const [recipeQty, setRecipeQty] = useState<number>(18);
  const [recipesDraft, setRecipesDraft] = useState<{ ingredientId: number; qtyPerUnit: number }[]>([]);

  function toggleMood(m: MoodKey) {
    setMoodTags((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
    );
  }

  function addRecipeLine() {
    if (recipeQty <= 0) return;
    setRecipesDraft((prev) => {
      const rest = prev.filter((x) => x.ingredientId !== recipeIngId);
      return [...rest, { ingredientId: recipeIngId, qtyPerUnit: Number(recipeQty) }];
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/menu', {
        method: 'POST',
        body: JSON.stringify({
          categoryId,
          name,
          description,
          price: Number(price),
          emoji,
          moodTags: moodTags.length ? moodTags : ['happy'],
          isAvailable: true,
          recipes: recipesDraft,
        }),
      });
      setName('');
      setDescription('');
      setRecipesDraft([]);
      setShowForm(false);
      onNotify('Đã thêm món mới và lưu công thức định lượng.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi thêm món mới.', 'bad');
    }
  }

  async function toggleAvailability(item: MenuItemView) {
    try {
      await apiFetch(`/api/menu/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isAvailable: !item.isAvailable }),
      });
      onNotify(
        item.isAvailable
          ? `Đã tạm tắt bán "${item.name}".`
          : `Đã mở bán lại "${item.name}".`,
      );
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái món.', 'bad');
    }
  }

  async function deleteItem(item: MenuItemView) {
    try {
      await apiFetch(`/api/menu/${item.id}`, { method: 'DELETE' });
      onNotify(`Đã xóa món "${item.name}" và ghi nhật ký thao tác.`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể xóa món.', 'bad');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-display">Thực đơn & Công thức</h2>
          <p className="text-sm text-[var(--muted)]">
            {items.length} món · tự động tính giá vốn và biên lợi nhuận từ định lượng nguyên liệu
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="h-10 px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Đóng biểu mẫu' : 'Thêm món mới'}</span>
          </button>
        )}
      </div>

      {showForm && canEdit && (
        <form
          onSubmit={handleCreate}
          className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4"
        >
          <h3 className="font-bold font-display text-lg">Tạo món & khai báo công thức</h3>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Tên món</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
                placeholder="Ví dụ: Latte caramel muối"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Danh mục</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Giá bán (đ)</label>
              <input
                type="number"
                min={5000}
                step={1000}
                required
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Biểu tượng</label>
              <input
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-center"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Mô tả ngắn</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
                placeholder="Hương vị đặc trưng..."
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--muted)] mb-2">
              Gắn tâm trạng gợi ý cho khách
            </span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MOOD_META) as MoodKey[]).map((key) => {
                const active = moodTags.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleMood(key)}
                    className={`h-9 px-3 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--bg)] border-[var(--line)]'
                    }`}
                  >
                    {MOOD_META[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--line)] space-y-3">
            <span className="block text-xs font-medium text-[var(--muted)]">
              Định lượng nguyên liệu cho 1 ly
            </span>
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={recipeIngId}
                onChange={(e) => setRecipeIngId(Number(e.target.value))}
                className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              >
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={recipeQty}
                onChange={(e) => setRecipeQty(Number(e.target.value))}
                className="w-24 h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num text-sm"
              />
              <button
                type="button"
                onClick={addRecipeLine}
                className="h-10 px-3.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm font-medium hover:border-[var(--accent)]"
              >
                + Thêm nguyên liệu
              </button>
            </div>
            {recipesDraft.length > 0 && (
              <div className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
                {recipesDraft.map((r) => {
                  const ing = ingredients.find((i) => i.id === r.ingredientId);
                  return (
                    <span key={r.ingredientId} className="font-mono-num">
                      {ing?.name}: {r.qtyPerUnit}
                      {ing?.unit}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="h-11 px-6 rounded-xl bg-[var(--accent)] text-white font-semibold"
          >
            Lưu món mới
          </button>
        </form>
      )}

      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--muted)] border-b border-[var(--line)] bg-[var(--bg)]">
              <tr>
                <th className="py-3 px-4 font-medium">Món</th>
                <th className="py-3 px-3 font-medium">Danh mục</th>
                <th className="py-3 px-3 font-medium">Công thức</th>
                <th className="py-3 px-3 text-right font-medium">Giá bán</th>
                <th className="py-3 px-3 text-right font-medium">Giá vốn</th>
                <th className="py-3 px-3 text-right font-medium">Biên lãi</th>
                <th className="py-3 px-4 text-right font-medium">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {items.map((item) => {
                const marginPct =
                  item.price > 0
                    ? Math.round(((item.price - item.costPrice) / item.price) * 100)
                    : 0;
                return (
                  <tr key={item.id} className="hover:bg-[var(--bg)]/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl" aria-hidden="true">
                          {item.emoji}
                        </span>
                        <div>
                          <div className="font-semibold">
                            {item.name}
                            {item.isExperiment && (
                              <span className="text-xs font-normal text-[var(--accent)]"> · Thử nghiệm</span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--muted)]">
                            {item.moodTags.map((k) => MOOD_META[k]?.label).join(' · ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[var(--muted)] whitespace-nowrap">
                      {item.categoryName}
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--muted)]">
                      {item.recipes.length
                        ? item.recipes
                            .map((r) => `${r.ingredientName} ${r.qtyPerUnit}${r.unit}`)
                            .join(' · ')
                        : 'Chưa khai báo'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold whitespace-nowrap">
                      {formatVnd(item.price)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[var(--muted)] whitespace-nowrap">
                      {formatVnd(item.costPrice)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[var(--ok)] whitespace-nowrap">
                      {marginPct}%
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {canEdit ? (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleAvailability(item)}
                              className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                                item.isAvailable
                                  ? 'border-[var(--ok)]/50 text-[var(--ok)]'
                                  : 'border-[var(--bad)]/50 text-[var(--bad)]'
                              }`}
                            >
                              {item.isAvailable ? 'Đang bán' : 'Tạm tắt'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteItem(item)}
                              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--bad)]"
                              aria-label={`Xóa ${item.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <span className={item.canMake ? 'text-[var(--ok)] text-xs' : 'text-[var(--bad)] text-xs'}>
                            {item.canMake ? 'Còn hàng' : 'Hết hàng'}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
