// @ts-check
import { installScrollRail } from '../scroll-rail.js';

if (typeof document !== 'undefined') {
  const install = root => {
    if (root.matches?.('.asset-links-wrap')) installScrollRail(root);
    root.querySelectorAll?.('.asset-links-wrap').forEach(node => installScrollRail(node));
  };
  install(document);
  new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => { if (node.nodeType === 1) install(node); });
      record.removedNodes.forEach(node => {
        if (!(node instanceof Element) || node.isConnected) return;
        node._ccRailCleanup?.();
        node.querySelectorAll('.asset-links-wrap').forEach(el => el._ccRailCleanup?.());
      });
    }
  }).observe(document.body, { childList:true, subtree:true });
}
