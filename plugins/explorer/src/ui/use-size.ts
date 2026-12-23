// PROTOTYPE. How large an element is, in pixels.
import { onMounted, onUnmounted, reactive, type Ref } from "vue";

export function useSize(element: Ref<HTMLElement | null>) {
  const size = reactive({ width: 0, height: 0 });
  const observer = new ResizeObserver(([entry]) => Object.assign(size, { width: entry!.contentRect.width, height: entry!.contentRect.height }));
  onMounted(() => observer.observe(element.value!));
  onUnmounted(() => observer.disconnect());
  return size;
}
