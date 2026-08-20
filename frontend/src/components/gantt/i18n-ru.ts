import { ru } from "date-fns/locale";

import type { GanttI18nOverrides } from "#/components/reui/gantt/gantt-i18n.tsx";

/** Russian labels for the ReUI Gantt (merged over defaults by the component). */
export const ganttI18nRu: GanttI18nOverrides = {
	labels: {
		today: "Сегодня",
		previous: "Назад",
		next: "Вперёд",
		addEvent: "Добавить событие",
		addTask: "Добавить задачу",
		allDay: "Весь день",
		loading: "Загрузка задач",
		event: "задача",
		events: (count) =>
			count === 1
				? "1 задача"
				: `${count} ${count % 10 === 1 && count % 100 !== 11 ? "задача" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 10 || count % 100 >= 20) ? "задачи" : "задач"}`,
		week: (weekNumber) => `Нед. ${weekNumber}`,
		resources: "Задачи",
		goToDate: "Перейти к дате",
		scheduleHint: "Нажмите, чтобы добавить задачу",
		scheduleHintDrag: "Нажмите или потяните, чтобы добавить задачу",
		reorder: "Переставить",
		selectView: "Шкала timeline",
		zoomIn: "Приблизить",
		zoomOut: "Отдалить",
		resizePanel: "Изменить ширину панели",
		jumpToBar: (title) => `Прокрутить к «${title}»`,
		progress: (percent) => `готово ${percent}%`,
		durationDays: (days) => (days === 1 ? "1 день" : `${days} дн.`),
		continues: "продолжается",
		scales: {
			day: "День",
			week: "Неделя",
			month: "Месяц",
			quarter: "Квартал",
			year: "Год",
		},
	},
};

export const ganttLocaleRu = ru;
