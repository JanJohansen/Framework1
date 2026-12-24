<script setup lang="ts">
/** The objects that lead to the selected one, such as the outlets of a power strip. A long group shows the first ones, and offers all of them in the list of objects. */
import { shownLinkCount, type LinkGroup } from "./links.ts";

const { groups, nameOf } = defineProps<{ groups: readonly LinkGroup[]; nameOf: (id: string) => string }>();
const emit = defineEmits<{ select: [id: string]; showAll: [group: LinkGroup] }>();
</script>

<template>
  <div class="links">
    <section v-for="group in groups" :key="group.title" class="group">
      <h3 class="group-title">{{ group.title }}</h3>
      <ul>
        <li v-for="linked in group.ids.slice(0, shownLinkCount)" :key="linked">
          <button type="button" class="quiet" @click="emit('select', linked)">{{ nameOf(linked) }}</button>
        </li>
        <li v-if="group.ids.length > shownLinkCount" class="more"><button type="button" @click="emit('showAll', group)">Show all {{ group.ids.length }} in the list</button></li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.group {
  border-top: 1px solid var(--f1-line);
  padding: 0.6rem 1rem;
}

h3 {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  font-weight: normal;
  margin: 0;
}

/* The names line up with their title, although a button has space around its text. */
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem 0.4rem;
  list-style: none;
  margin: 0 -0.5rem;
  padding: 0;
}

.quiet {
  color: var(--f1-accent);
  min-width: var(--f1-control);
  overflow-wrap: anywhere;
  padding-inline: 0.5rem;
  text-align: left;
}
</style>
