import { store } from "../main.js";
import { embed, formatDate, getEngineSelect, doStuff, getThumbnailImage, incVisits, getYoutubeIdFromUrl, getLevelThumbnail, listLevelNameFilter, getFpsSelect } from "../util.js";
import { score } from "../score.js";
import { fetchChangelog, fetchEditors, fetchListPage, getSpamMethods } from "../content.js";

import Spinner from "../components/Spinner.js";
import LevelAuthors from "../components/List/LevelAuthors.js";

const roleIconMap = {
    owner: "crown",
    admin: "user-gear",
    helper: "user-shield",
    dev: "code",
    trial: "user-lock",
};

export default {
    components: { Spinner, LevelAuthors },
    template: `
        <main v-if="loading">
            <Spinner></Spinner>
        </main>
        <main v-else class="page-list">
            <div class="list-container">
		<div style="display: grid;">
			<input v-model="searchQuery" placeholder="Input text to Filter! here..." class="btn" type="text" id="filterForLevelName"/>
		</div>
                <table class="list" v-if="list && list.length">
                    <tr v-for="(item, i) in filteredListDisplay" :key="item.originalIndex">
                                <td class="rank">
                                    <p v-if="item.originalIndex + 1 <= 5000" class="type-label-lg">#{{ item.originalIndex + 1 }}</p>
                                    <p v-else class="type-label-lg">Legacy</p>
                                </td>
                                <td class="level" :class="{ 'active': selected === item.originalIndex, 'error': !item.level }">
                                    <button id="levelThumbnailReal" :disabled="!item.level" @click="selected = item.originalIndex" style="background-color: rgb(255 0 0 / 0); width: 90%; margin: 0.5em;" :style="item.level ? getLevelThumbnail(item.originalIndex, list) : {}" :class="{ 'active': selected === item.originalIndex, 'error': !item.level }">
                                        <span class="type-label-lg
                                        ">{{ item.level?.name || \`Error (\${item.err}.json)\` }}</span>
                                        <span class="type-label-sm">Verified by {{ item.level?.verifier }}</span>
                                    </button>
                                </td>
                    </tr>
                </table>
                <p v-if="list && list.length > 0 && filteredListDisplay && filteredListDisplay.length === 0" class="type-body-lg">
					<br>
                    No levels found matching your search.
                </p>
                <button
                    v-if="list && list.length < totalLevels"
                    class="btn"
                    :disabled="loadingMore"
                    @click="loadMore()"
                >
                    {{ loadingMore ? 'Loading...' : 'Show More (' + Math.min(500, totalLevels - list.length) + ')' }}
                </button>
            </div>
            <div class="level-container">
			<a v-if="level" @click="selected = null">back</a>
                <div class="level" v-if="level">
					<div style="display: flex; flex-direction: column; gap: 1rem; width: 100%; justify-self: center;">
                    <div class="button-holder" style="gap: 1em; ">
                        <h1>{{ level.name }}</h1>
                    </div>
                    <h1 style="border-bottom: 1px solid #808080;padding-bottom: 8px;"></h1>
					<p class="desc" v-if="level.description" v-html="level.description"></p>
					</div>
                    <LevelAuthors :author="level.author" :creators="level.creators" :verifier="level.verifier" :engine="level.engine"></LevelAuthors>
                    <iframe class="video" id="videoframe" :src="video" frameborder="0" allowfullscreen scrolling="no" allow="encrypted-media *; fullscreen *;" style="border-radius: 1rem;"></iframe>
                    <ul class="stats">
                        <li>
                            <div class="type-title-sm">Points when completed</div>
                            <p>{{ score(selected + 1, 100, level.percentToQualify) }}</p>
                        </li>
                        <li>
                            <div class="type-title-sm">ID</div>
                            <p>{{ level.id }}</p>
                        </li>
                        <li>
                            <div class="type-title-sm">Method</div>
                            <p>{{ level.password || 'Free to Copy' }}</p>
                        </li>
                    </ul>
                    <h2>Records ({{ level.records.length }})</h2>
                    <p v-if="selected + 1 <= 200"><strong>{{ level.percentToQualify }}%</strong> or better to qualify</p>
                    <p v-else-if="selected +1 <= 500"><strong>100%</strong> or better to qualify</p>
                    <p v-else>This level does not accept new records.</p>
                    <p v-if="level.legacy">This level should be beaten with legacy hitboxes</p>
                    <p v-else-if="level.legacy == false">This level must be beaten using the new hitboxes</p>
                    <p v-if="level.twoplayer">This level must be beaten solo to qualify</p>
                    <table class="records">
                        <tr v-for="record in level.records" class="record">
                            <td class="percent">
                                <p>{{ record.percent }}%</p>
                            </td>
                            <td class="user">
                                <a :href="record.link" target="_blank" class="type-label-lg">{{ record.user }}</a>
                            </td>
                            <td class="mobile">
                                <img v-if="record.mobile" :src="\`/assets/phone-landscape\${store.dark ? '-dark' : ''}.svg\`" alt="Mobile">
                            </td>
                            <td class="hz">
                                <p>{{ record.hz }}</p>
                            </td>
                        </tr>
                    </table>
                </div>
                    <div v-else-if="selected == null" class="level" style="height: 100%; display: flex; justify-content: center; align-items: center; text-align: center;">
                    <h2>Welcome to RSCL v1.0!</h2>
                    <p>Click the levels on the left side to see information about them!</p>
                    <p>For more information about the submission rules check the right side!</p>
                    <button class="btn" @click="selectRandomLevel()">
                    	<span class="type-label-lg">I'm feeling lucky</span>
					</button>
                    <h2>Filter levels:</h2>
            <form action="#" class="type-label-lg">
                <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                    <div style="display: flex; gap: 12px; align-items: center;">
                       <label style="cursor: pointer;">
                         <input type="radio" name="method" value="All" v-model="engineSelected" checked> Any Method
                           </label>
                       <label style="cursor: pointer;">
                         <input type="radio" name="method" value="Alternating" v-model="engineSelected"> Alternating
                           </label>
                       <label style="cursor: pointer;">
                         <input type="radio" name="method" value="Jitter" v-model="engineSelected"> Jitter
                           </label>
                       <label style="cursor: pointer;">
                         <input type="radio" name="method" value='["Altjitter","Alterjitter","Ludwig"]' v-model="engineSelected"> Alterjitter/Ludwig
                           </label>
                       <label style="cursor: pointer;">
                         <input type="radio" name="method" value="Rake" v-model="engineSelected"> Rake
                           </label>
                       </div>
                       <button class="btn" type="button" @click="showMoreFilters = !showMoreFilters">
                           {{ showMoreFilters ? 'Hide More Filters' : 'Show More Filters' }}
                       </button>
                       <div v-if="showMoreFilters" style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
                           <label v-for="method in additionalSpamMethods" :key="method" style="cursor: pointer;">
                               <input type="radio" name="method" :value="method" v-model="engineSelected"> {{ method }}
                           </label>
                       </div>
 
                         <input type="text" class="btn" v-model="fpsSelected" id="FPS" name="FPS" placeholder="Enter FPS" autocomplete="off">
 
                         <button class="btn" type="button" @click="applyFilters()">Filter</button>
                </div>
            </form>
                    <a class="nav__icon" href="https://discord.gg/NC7TGhktCJ">
                        <img src="../assets/discord.svg" alt="Discord Logo" />
                    </a>
                    <p>
                        <a href="https://discord.gg/NC7TGhktCJ">
                            join our discord please
                        </a>
                    </p>
					<h2>Changelog</h2>
					<main style="display: flex; flex-direction: column; align-items: left; gap: 24px; text-align: left; overflow: hidden; overflow-y: auto; max-height: 300px; width: 700px; border: 3px solid var(--color-primary); border-radius: 5px;">
					    <div v-for="group in changelogByDate" :key="group.date" style="display: flex; flex-direction: column; align-items: left; gap: 12px; overflow: visible; margin-left: 10px; margin-top: 12px">
					        <h2>{{ formatDate(group.date) }} (Eastern Time)</h2>
					        <p v-for="change in group.changes" :key="change.source + change.action + change.level" class="cl">
					            - {{ formatChangelogChange(change) }}
					        </p>
					    </div>
					</main>
                </div>
            </div>
            <div class="meta-container">
                <div class="meta">
                    <div class="errors" v-show="errors.length > 0">
                        <p class="error" v-for="error of errors">{{ error }}</p>
                    </div>
                    <div class="og">
                        <p class="type-label-md">Website layout made by <a href="https://tsl.pages.dev" style="text-decoration: underline;" target="_blank">TheShittyList</a>. <br> UI inspired by <a href="https://aredl.net" style="text-decoration: underline;" target="_blank">The All Rated Extreme Demons List</a>. <br> Points equation stolen from <a href="https://list-calc.finite-weeb.xyz" style="text-decoration: underline;" target="_blank">this peak website</a> and <a href="https://www.pointercrate.com" style="text-decoration: underline;" target="_blank">Pointercrate</a>.</p>
		    </div>
                    <template v-if="editors">
                        <h2>List Moderators</h2>
                        <ol class="editors">
                            <li v-for="editor in editors">
                                <img :src="\`/assets/\${roleIconMap[editor.role]}\${store.dark ? '-dark' : ''}.svg\`" :alt="editor.role">
                                <a v-if="editor.link" class="type-label-lg link" target="_blank" :href="editor.link">{{ editor.name }}</a>
                                <p v-else>{{ editor.name }}</p>
                            </li>
                        </ol>
                    </template>
                    <h2>Submission Requirements</h2>
                    <h3 style="font-weight: 550;">
                        Record submission:
                    </h3>
                    <p>
                        - Achieved the record without using hacks, if you are blacklisted we may request to see your settings or mods
                    </p>
                    <p>
                        - Beat levels with the required methods/FPS
                    </p>
                    <p>
                        - Use of bots or autoclickers will result in being placed on the player blacklist unless they can prove to us that they are trustworthy
                    </p>
                    <p>
                        - If a mod asks you for raw footage or to proof stream, be prepared to comply
                    </p>
                    <h3 style="font-weight: 550;">
                        Level requirement:
                    </h3>
                    <p>
                        - Decoration is not required, but don't repeatedly submit slop or your levels will be denied
                    </p>
                    <p>
			- Levels must be made on Real GD, submit SGD levels to the Definitive Demon List
                    </p>
                    <p>
                        - Boring remakes will be denied unless they are part of an inside joke
                    </p>
                </div>
            </div>
        </main>
    `,
    data: () => ({
        list: [],
        totalLevels: 0,
        editors: [],
        loading: true,
        loadingMore: false,
        selected: null,
        engineAsked: getEngineSelect(),
        fpsAsked: getFpsSelect(),
        engineSelected: "All",
        fpsSelected: "",
        showMoreFilters: false,
		grat: "../assets/levels/",
        fileFormat: "h",
        sdhfkjsdbhfkjs: "assets/levels/B R A I N S P A C E.png",
        levelSearch: null,
        searchQuery: '',
        ii: 0,
        blt: 0,
        errors: [],
        changelog: [],
        roleIconMap,
        store,
    }),
    computed: {
        additionalSpamMethods() {
            const existing = new Set([
                "alternating",
                "jitter",
                "ludwig",
                "altjitter",
                "alterjitter",
                "rake",
            ]);
            const found = new Map();

            for (const entry of this.list || []) {
                const level = entry?.[0];
                if (!level) continue;

                for (const method of getSpamMethods(level.password)) {
                    const key = method.toLowerCase();
                    if (existing.has(key)) continue;
                    if (!found.has(key)) found.set(key, method);
                }
            }

            return [...found.values()].sort((a, b) =>
                a.localeCompare(b, undefined, { sensitivity: "base" })
            );
        },
        getDemonDifficulty() {
            if (this.selected == null) {
                return 0;
            } else {
                const level = this.list[this.selected]?.[0];
                if (!level) {
                    return 0;
                }
                if (level.demonDifficulty == "Iraq Demon") {
                    this.fileFormat = '.svg';
                } else {
                    this.fileFormat = '.png';
                }
                if (level.demonDifficulty == "PETA Demon") {
                    return "https://www.peta.org/wp-content/themes/peta/src/assets/images/svgs/peta-logo.svg";
                } else if (level.demonDifficulty == "Poopy Demon") {
                    return "https://raw.githubusercontent.com/twitter/twemoji/a6f943b958d94b2b82f886aa540b915d9a694a75/assets/svg/1f4a9.svg";
                } else if (level.demonDifficulty == "love Demon") {
                    return "https://upload.wikimedia.org/wikipedia/commons/c/c8/Twemoji15.0.2_1fa77.svg";
                } else if (level.demonDifficulty == "Top 14 Very Hard Timing Map Very Demon") {
                    return "https://media.tenor.com/ejuK2N9toPMAAAAe/gd-geometry-dash.png";
                } else if (level.name == "Lucid Dreaming") {
                    return "https://upload.wikimedia.org/wikipedia/commons/7/72/Twemoji_1f634.svg";
                }
                // Playstation Vita credit: https://image.ceneostatic.pl/data/products/13107195/i-sony-playstation-vita-wifi.jpg can we even use this legally idk don't sue
                return encodeURI(`assets/difficulties/${level.demonDifficulty}${this.fileFormat}`);
            }
        },
        level() {
            if (this.selected == null) {
                return 0;
            } else {
                return this.list[this.selected]?.[0] || null;
            }
        },
        originalListWithIndex() {
            return (this.list || []).map(([level, err], index) => ({
                level,
                err,
                originalIndex: index,
            }));
        },
        filteredListDisplay() {
    let filtered = this.originalListWithIndex;
    if (this.searchQuery.trim()) {
        const searchTerm = this.searchQuery.toLowerCase();
        filtered = filtered.filter(item => 
            item.level?.name?.toLowerCase().includes(searchTerm)
        );
    }
    if (this.engineAsked && this.engineAsked !== "All") {
        const engineFilter = Array.isArray(this.engineAsked) ? this.engineAsked : [this.engineAsked];
        filtered = filtered.filter(item =>
            (item.level?.password || '')
                .split('/')
                .map(s => s.trim())
                .some(pwd => engineFilter.some(filter =>
                    pwd.toLowerCase() === String(filter).toLowerCase()
                ))
        );
    }
    if (this.fpsAsked && this.fpsAsked.trim() !== "") {
        const fpsLower = this.fpsAsked.toLowerCase();
        filtered = filtered.filter(item =>
            (item.level?.password || '')
                .split('/')
                .map(s => s.trim().replace(/fps/i, '').toLowerCase())
                .some(pwd => pwd === fpsLower)
        );
    }

    return filtered;
},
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
		originalPacksWithIndex() {
            console.error(this.packs);
            return this.packs;
        },
        video() {
            if (!this.level.showcase) {
				console.warn("! Level Names:");
				for (let i = 0; i < this.list.length; i++) {
                    console.warn(this.list[i][0].name);
                }
				console.warn("! Level Info:");
				for (let i = 0; i < this.list.length; i++) {
                    console.warn(this.list[i][0].name + "⓪" + this.list[i][0].verifier + "⓪" + this.list[i][0].author + "⓪" + this.list[i][0].engine + "⓪");
                }
				console.warn("! Level URL's:");
                for (let i = 0; i < this.list.length; i++) {
                    console.warn(this.list[i][0].id + "⓪" + this.list[i][0].itchLink + "⓪" + this.list[i][0].itchLink2 + "⓪");
                }
				console.warn("! Level Videos:");
                for (let i = 0; i < this.list.length; i++) {
                    console.warn(getYoutubeIdFromUrl(this.list[i][0].verification));
                }
				
                return embed(this.level.verification);
            }

            return embed(
                this.toggledShowcase
                    ? this.level.showcase
                    : this.level.verification
            );
        },
    },
    watch: {
        filteredListDisplay: {
            handler(newList) {
                if (newList.length === 0) {
                    this.selected = null;
                }
            },
        },
    },
    async mounted() {
        try {
            const [firstPage, editors] = await Promise.all([
                fetchListPage(0),
                fetchEditors(),
            ]);
            this.list = firstPage.list;
            this.totalLevels = firstPage.total;
            this.editors = editors;

            this.errors.push(
                ...this.list
                    .filter(([_, err]) => err)
                    .map(([_, err]) => `Failed to load level. (${err}.json)`)
            );
            if (!this.editors) {
                this.errors.push("Failed to load list editors.");
            }
            try {
                this.changelog = await fetchChangelog();
            } catch (error) {
                console.error("Failed to load changelog.", error);
                this.errors.push("Failed to load changelog.");
            }

            const selectedRank = Number(
                new URLSearchParams(document.location.search).get("selected")
            );
            const requestedIndex = selectedRank - 1;
            if (
                Number.isInteger(selectedRank) &&
                selectedRank >= 1 &&
                selectedRank <= this.totalLevels
            ) {
                while (this.list.length <= requestedIndex) {
                    if (!(await this.loadMore())) break;
                }
                this.selected = this.list[requestedIndex]?.[0]
                    ? requestedIndex
                    : null;
            }
        } catch (error) {
            console.error("Failed to initialize list page.", error);
            this.list = null;
            this.errors = [
                "Failed to load list. Retry in a few minutes or notify list staff.",
            ];
        } finally {
            this.loading = false;
        }
    },
    methods: {
    async loadMore() {
        if (this.loadingMore || this.list.length >= this.totalLevels) {
            return false;
        }

        this.loadingMore = true;
        try {
            const page = await fetchListPage(this.list.length);
            this.list.push(...page.list);
            this.totalLevels = page.total;
            this.errors.push(
                ...page.list
                    .filter(([_, err]) => err)
                    .map(([_, err]) => `Failed to load level. (${err}.json)`)
            );
            return true;
        } catch (error) {
            console.error("Failed to load more levels.", error);
            this.errors.push("Failed to load more levels. Please try again.");
            return false;
        } finally {
            this.loadingMore = false;
        }
    },
    selectRandomLevel() {
        const availableIndices = (this.list || [])
            .map(([level], index) => level ? index : -1)
            .filter(index => index !== -1);
        this.selected = availableIndices.length
            ? availableIndices[Math.floor(Math.random() * availableIndices.length)]
            : null;
    },
    applyFilters() {
        this.engineAsked = this.engineSelected;
        this.fpsAsked = this.fpsSelected.trim() || null;
        try {
            const parsed = JSON.parse(this.engineAsked);
            if (Array.isArray(parsed)) this.engineAsked = parsed;
        } catch (e) {
        }
    },
        embed,
        score,
        getLevelThumbnail,
        getThumbnailImage,
        formatDate,
        listLevelNameFilter,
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
