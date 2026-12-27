// v-fresh="id": what was just added gets the cursor in its first field, so it is seen what appeared and typing can go on.
import { useStore } from './store.js';

const { view } = useStore();

export const vFresh = {
  mounted(el, { value }) {
    if (!value || view.fresh !== value) return;
    view.fresh = 0;
    el.querySelector('input:not([type="checkbox"]), select')?.focus();
  },
};
