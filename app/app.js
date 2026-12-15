// Raíz de la aplicación: conecta los módulos. No contiene lógica propia.
import { loadLast } from './storage.js';
import { initForm, submitForm } from './ui/form.js';
import { generateAndShow } from './ui/generate.js';
import { isNarrow, scrollToResults } from './ui/dom.js';
import { initEditor } from './ui/editor.js';
import { initProjects } from './ui/projects.js';
import { initShare, configFromLocation } from './ui/share.js';
import { initDownloads } from './ui/downloads.js';
import { initAssistant } from './ui/assistant.js';
import { initView3d } from './ui/view3d.js';
import { initBudget } from './ui/budget.js';
import { initModes, showSection } from './ui/modes.js';
import { initBridge } from './ui/bridge.js';
import { initHouseUi } from './house/ui/index.js';
import { initAbout } from './ui/about.js';

initForm({
  initial: configFromLocation() || loadLast(),
  onSubmit(cfg) {
    if (generateAndShow(cfg) && isNarrow()) scrollToResults();
  },
});
initEditor();
initProjects();
initShare();
initDownloads();
initAssistant();
initView3d();
initBudget();
initModes();
initBridge({ showSection });
initHouseUi();
initAbout();
submitForm();
