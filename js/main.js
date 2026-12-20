import routes from './routes.js';

const easterEggTitle = "We are not a cult lmao its a cube game stfu";

if (Math.floor(Math.random() * 250) === 0) {
    document.title = easterEggTitle;
}

function readBooleanPreference(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return typeof value === "boolean" ? value : fallback;
    } catch {
        return fallback;
    }
}

export const store = Vue.reactive({
    dark: readBooleanPreference('dark', true),
    darker: readBooleanPreference('darker', false),
    toggleDark() {
        if (this.dark == true && this.darker == false) {
            this.darker = true;
        } else {
            this.darker = false;
            this.dark = !this.dark;
        }
        localStorage.setItem('dark', JSON.stringify(this.dark));
        localStorage.setItem('darker', JSON.stringify(this.darker));
    },
});
const app = Vue.createApp({
    data: () => ({ store }),
});
const router = VueRouter.createRouter({
    history: VueRouter.createWebHashHistory(),
    routes,
});
app.use(router);

app.mount('#app');
