/** 宿主与独立启动共用的服务映射（不依赖 Schemastery，便于单测/本地起服务）。 */
import { version, displayVersion, build } from '../lib/version.js'

export function createServices(workbench) {
  return {
    version,
    displayVersion,
    buildDate: build,
    capabilities: ['bootstrap', 'profile', 'health', 'write', 'trials', 'data-dir'],
    bootstrap: () => workbench.bootstrap(),
    dataDir: () => workbench.dataDir,
    switchDataDir: (dir) => workbench.switchRoot(dir),
    createProfile: (body) => workbench.createProfile(body),
    updateFacts: (key, facts) => workbench.updateFacts(key, facts),
    addEntry: (key, kind, data) => workbench.addEntry(key, kind, data),
    addApplication: (key, data) => workbench.addApplication(key, data),
    updateApplication: (id, patch) => workbench.updateApplication(id, patch),
    setPrivacy: (key, kind, id, priv) => workbench.setPrivacy(key, kind, id, priv),
    setSaved: (key, kind, savedKey, saved) => workbench.setSaved(key, kind, savedKey, saved),
    trialMatch: (keyword) => workbench.trialMatch(keyword),
  }
}
