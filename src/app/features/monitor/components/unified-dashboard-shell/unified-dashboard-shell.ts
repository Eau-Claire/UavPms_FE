import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

// 'alert' (vàng) và 'info' (xanh ngọc) chỉ dùng cho biểu đồ cần 3 màu tách bạch.
export type DashboardTone = 'navy' | 'danger' | 'warning' | 'success' | 'neutral' | 'alert' | 'info';
export interface DashboardLink {
  label: string;
  route: string | readonly string[];
  query?: Readonly<Record<string, string>>;
}
export interface DashboardKpi {
  id: string;
  label: string;
  value: string | number | null;
  detail?: string;
  tone?: DashboardTone;
  link?: DashboardLink;
  /** Mở tab bên dưới thay vì sang trang khác, khi KPI đếm đúng danh sách của tab đó. */
  tab?: string;
}
interface DashboardBar {
  id: string;
  label: string;
  value?: string;
  segments: readonly { value: number; tone?: DashboardTone }[];
}
export interface DashboardChart {
  id: string;
  label: string;
  bars: readonly DashboardBar[];
  max?: number;
  detail?: string;
  /** Chú thích màu dạng vạch ngắn (giống bản đồ), thay cho câu mô tả khó đọc. */
  legend?: readonly { label: string; tone: DashboardTone }[];
  marker?: string;
}
export interface DashboardItem {
  id: string;
  title: string;
  context?: string;
  meta?: string;
  /** Mức ưu tiên tách riêng cột với trạng thái xử lý (ví dụ Khẩn cấp | Chưa lập phiếu). */
  priority?: string;
  priorityTone?: DashboardTone;
  status?: string;
  tone?: DashboardTone;
  action?: DashboardLink;
}
export interface DashboardTab {
  id: string;
  label: string;
  count: number | null;
  rows: readonly DashboardItem[];
  links?: readonly DashboardLink[];
  error?: string;
  loading?: boolean;
  urgent?: boolean;
  columns?: readonly [string, string, string, string, string, string];
  /** Ghi chú trung tính (không phải lỗi), ví dụ phạm vi dữ liệu đang xét. */
  note?: string;
  /** Câu báo trống riêng của tab, nói rõ tab chỉ đếm loại đầu việc nào. */
  emptyText?: string;
}
export interface DashboardView {
  title: string;
  context: string;
  updatedAt: number | null;
  kpis: readonly DashboardKpi[];
  charts: readonly DashboardChart[];
  tabs: readonly DashboardTab[];
  defaultTab?: string;
  regions?: readonly { id: string; label: string }[];
  regionId?: string;
  cta?: DashboardLink;
  errors?: readonly string[];
  loading?: boolean;
}

const PREVIEW = 5;
const NUMBER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

@Component({
  selector: 'app-unified-dashboard-shell',
  imports: [RouterLink],
  templateUrl: './unified-dashboard-shell.html',
  styleUrl: './unified-dashboard-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnifiedDashboardShell {
  readonly view = input.required<DashboardView>();
  readonly refresh = output();
  readonly regionChange = output<string>();
  readonly tabChange = output<string>();
  private readonly selected = signal<string | null>(null);

  protected readonly active = computed<DashboardTab | undefined>(() => {
    const { tabs, defaultTab } = this.view();
    return tabs.find(tab => tab.id === this.selected())
      ?? tabs.find(tab => tab.id === defaultTab) ?? tabs[0];
  });
  protected readonly rows = computed(() => this.active()?.rows.slice(0, PREVIEW) ?? []);

  protected choose(id: string): void {
    this.selected.set(id);
    this.tabChange.emit(id);
  }

  protected move(event: KeyboardEvent, id: string): void {
    const tabs = this.view().tabs;
    const supported = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!supported.includes(event.key) || !tabs.length) return;
    const current = tabs.findIndex(tab => tab.id === id);
    let next = (current + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    event.preventDefault();
    const button = event.currentTarget;
    if (!(button instanceof HTMLElement)) return;
    this.choose(tabs[next].id);
    button.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  }

  protected value(value: string | number | null): string {
    if (value === null || value === '') return '—';
    if (typeof value === 'string') return value;
    return Number.isFinite(value) ? NUMBER.format(value) : '—';
  }

  protected barValue(bar: DashboardBar): string {
    if (bar.value !== undefined) return bar.value;
    if (!bar.segments.length) return '—';
    return this.value(bar.segments.reduce((sum, segment) => sum + segment.value, 0));
  }

  protected footerLabel(label: string): string {
    return label.endsWith('→') ? label : label + ' →';
  }

  protected width(value: number, chart: DashboardChart): number {
    const total = chart.max ?? Math.max(1, ...chart.bars.map(bar => bar.segments.reduce((sum, part) => sum + part.value, 0)));
    return Number.isFinite(value) && total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  }
}
