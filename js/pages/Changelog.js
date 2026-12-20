import { fetchChangelog } from '../content.js';
import { formatDate } from '../util.js';

export default {
    data: () => ({
        loading: true,
        changelog: [],
        error: null,
    }),
    template: `
        <main class="changelog-container">
            <p v-if="loading">Loading changelog...</p>
            <p v-else-if="error">{{ error }}</p>
            <div v-else class="changelog">
                <section v-for="group in changelogByDate" :key="group.date">
                    <h2>{{ formatDate(group.date) }} (Eastern Time)</h2>
                    <p v-for="change in group.changes" :key="change.source + change.action + change.level">
                        {{ formatChangelogChange(change) }}
                    </p>
                </section>
            </div>
        </main>
    `,
    computed: {
        changelogByDate() {
            const groups = new Map();
            for (const change of this.changelog) {
                if (!groups.has(change.date)) {
                    groups.set(change.date, []);
                }
                groups.get(change.date).push(change);
            }
            return [...groups.entries()].map(([date, changes]) => ({ date, changes }));
        },
    },
    async mounted() {
        try {
            this.changelog = await fetchChangelog();
        } catch (error) {
            console.error("Failed to load changelog.", error);
            this.error = "Failed to load changelog.";
        } finally {
            this.loading = false;
        }
    },
    methods: {
        formatDate,
        formatChangelogChange(change) {
            if (change.action === "added") {
                return `${change.level} was added at #${change.rank}`;
            }
            if (change.action === "removed") {
                return `${change.level} was removed from #${change.rank}`;
            }
            const direction = change.to < change.from ? "moved up" : "moved down";
            return `${change.level} ${direction} from #${change.from} to #${change.to}`;
        },
    },
};
