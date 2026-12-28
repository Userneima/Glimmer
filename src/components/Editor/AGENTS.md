# Editor Module Rules

它只回答一个问题：改富文本编辑器、工具栏、任务列表交互时，必须保住哪些行为。

## 接手入口

- `Editor.tsx` 是 Tiptap 编辑器主体。
- `EditorToolbar.tsx` 是吸顶的细条工具栏（右侧带字数和编辑时间），窄屏横滑；触屏点按要区分点和滑。
- `TextBubbleMenu.tsx` 是选中文本时的上下文操作，文字颜色直接排在里面，上色和清除的规则在 `textColor.ts`。表格气泡菜单已于 2026-09-22 下线。
- `EditorShortcuts.ts` 执行快捷键，按键清单在 `src/utils/shortcuts.ts`。新增或改键只改这两处；在扩展里另写 `addKeyboardShortcuts`，用户改键后旧键仍会触发，设置里也看不到。
- `TaskCarryoverPrompt.tsx` 负责跨日任务结转提示。
- `diarySwitch.ts` 切换日记：一个编辑器换整份状态，撤销、光标、滚动各篇独立。换正文走这里，直接 `setContent` 会把两篇的撤销记录混在一起。
- `LinkMenu.tsx` 是链接的添加、打开、修改；地址校验在 `src/utils/links.ts`。
- `transientHighlights.ts` 画搜索命中和待加链接的选区，只画在屏幕上，不进 HTML。

## 边界

- `Diary.content` 是正文真相源，保存 HTML 时不能丢失未知属性。
- 任务条目有三种外观：未勾、打勾、打叉。判断是否完成只认 `checked`（打叉也是 `checked`），`markState='dropped'` 只区分「打勾 / 打叉」；跨日挪移、长期在做、父项勾选都按 `checked` 走。改勾选框时不要绕过这条（自绘在 `taskItemMark.ts`）。
- `Editor.tsx` 里保留 `Table` / `TableRow` / `TableCell` / `TableHeader` 四个基础节点，只为旧正文里的表格能正常渲染。删掉任何一项，Tiptap 解析旧内容时都会把 `<table>` 静默丢掉——这不是清理，是改写用户正文。新建表格的入口（工具栏按钮与气泡菜单）已下线，不要恢复。
- 编辑器光标、任务列表、标题层级按钮的可见反馈优先级高于代码简洁度。
- 工具栏按钮的亮灭用 `useEditorState` 读，直接读 `editor.isActive` 不会跟着光标更新。

## 验证

- 改编辑器后至少手动复核：普通段落、H1-H4、任务列表、保存刷新。
- 改 Tiptap 扩展或 HTML 序列化后必须运行 `npm run build:web`。
