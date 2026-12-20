import { fetchListCount, fetchListPage } from "../content.js";
import Spinner from "../components/Spinner.js";
import { formatDate, getThumbnailImage } from "../util.js";

const easternTimeZone = "America/New_York";
const firstEligibleLevelIndex = 600;

function getEasternDateParts(date) {
    return Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
            timeZone: easternTimeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        })
            .formatToParts(date)
            .map(({ type, value }) => [type, value]),
    );
}

export function getEasternDate(date = new Date()) {
    const parts = getEasternDateParts(date);
    return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getNextEasternMidnight(now = new Date()) {
    const today = getEasternDateParts(now);
    const tomorrow = new Date(
        Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day) + 1),
    );
    const utcMidnight = Date.UTC(
        tomorrow.getUTCFullYear(),
        tomorrow.getUTCMonth(),
        tomorrow.getUTCDate(),
    );
    const localParts = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
            timeZone: easternTimeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        })
            .formatToParts(new Date(utcMidnight))
            .map(({ type, value }) => [type, value]),
    );
    const localTimeAsUtc = Date.UTC(
        Number(localParts.year),
        Number(localParts.month) - 1,
        Number(localParts.day),
        Number(localParts.hour),
        Number(localParts.minute),
        Number(localParts.second),
    );

    return utcMidnight - (localTimeAsUtc - utcMidnight);
}

export function getDailyLevelIndex(date, count) {
    if (!Number.isInteger(count) || count < 1) {
        throw new Error("The level count must be a positive integer.");
    }

    let hash = 2166136261;
    for (let index = 0; index < date.length; index++) {
        hash = Math.imul(hash ^ date.charCodeAt(index), 16777619);
    }

    return (hash >>> 0) % count;
}

export default {
    components: { Spinner },
    template: `
        <main v-if="loading" class="page-daily">
            <Spinner></Spinner>
        </main>
        <main v-else class="page-daily">
            <p v-if="error" class="daily-error" role="alert">{{ error }}</p>
            <section v-else-if="level" class="daily-card">
                <p class="type-label-md">Daily Level · {{ formatDate(easternDate) }} (Eastern Time)</p>
                <img
                    class="daily-thumbnail"
                    :src="getThumbnailImage(level.name)"
                    :alt="level.name + ' thumbnail'"
                >
                <h1>{{ level.name }}</h1>
                <p>List rank: #{{ rank }}</p>
                <p class="daily-countdown">
                    Next level in <strong>{{ countdown }}</strong>
                </p>
                <div class="daily-level-id">
                    <span class="type-title-sm">ID</span>
                    <strong>{{ level.id ?? 'Not listed' }}</strong>
                </div>
                <a v-if="level.verification" :href="level.verification" target="_blank" rel="noopener noreferrer">
                    Watch verification
                </a>
                <p class="type-label-md">A new level is selected at midnight Eastern Time.</p>
            </section>
        </main>
    `,
    data: () => ({
        loading: true,
        level: null,
        rank: null,
        easternDate: "",
        error: null,
        totalLevels: 0,
        nextMidnight: null,
        secondsUntilReset: 0,
        isUnmounted: false,
        midnightTimer: null,
        countdownTimer: null,
    }),
    async mounted() {
        try {
            this.totalLevels = await fetchListCount();
            if (this.totalLevels <= firstEligibleLevelIndex) {
                throw new Error("The level list has no entries ranked after #600.");
            }

            await this.loadDailyLevel();
            this.nextMidnight = getNextEasternMidnight();
            this.updateCountdown();
            this.countdownTimer = setInterval(() => this.updateCountdown(), 1000);
            this.scheduleMidnightRefresh();
        } catch (error) {
            console.error("Failed to load the daily level.", error);
            this.error = "Failed to load the daily level. Please try again later.";
        } finally {
            this.loading = false;
        }
    },
    beforeUnmount() {
        this.isUnmounted = true;
        if (this.midnightTimer !== null) {
            clearTimeout(this.midnightTimer);
        }
        if (this.countdownTimer !== null) {
            clearInterval(this.countdownTimer);
        }
    },
    computed: {
        countdown() {
            const hours = Math.floor(this.secondsUntilReset / 3600);
            const minutes = Math.floor((this.secondsUntilReset % 3600) / 60);
            const seconds = this.secondsUntilReset % 60;
            return [hours, minutes, seconds]
                .map((value) => String(value).padStart(2, "0"))
                .join(":");
        },
    },
    methods: {
        formatDate,
        getThumbnailImage,
        async loadDailyLevel() {
            const date = getEasternDate();
            const eligibleLevelCount = this.totalLevels - firstEligibleLevelIndex;
            const index = firstEligibleLevelIndex
                + getDailyLevelIndex(date, eligibleLevelCount);
            const { list } = await fetchListPage(index, 1);
            const [level, failedPath] = list[0] || [];

            if (!level) {
                throw new Error(`Failed to load daily level ${failedPath || index + 1}.`);
            }

            this.level = level;
            this.rank = index + 1;
            this.easternDate = date;
            this.error = null;
        },
        updateCountdown() {
            this.secondsUntilReset = Math.max(
                0,
                Math.ceil((this.nextMidnight - Date.now()) / 1000),
            );
        },
        scheduleMidnightRefresh() {
            if (this.isUnmounted) {
                return;
            }

            const delay = Math.max(1, this.nextMidnight - Date.now() + 25);
            this.midnightTimer = setTimeout(async () => {
                try {
                    await this.loadDailyLevel();
                } catch (error) {
                    console.error("Failed to refresh the daily level.", error);
                    this.error = "Failed to load the daily level. Please try again later.";
                } finally {
                    if (!this.isUnmounted) {
                        this.nextMidnight = getNextEasternMidnight();
                        this.updateCountdown();
                        this.scheduleMidnightRefresh();
                    }
                }
            }, delay);
        },
    },
};
