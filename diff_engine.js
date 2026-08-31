export function generateFirestoreDiff(oldData, newData) {
  const operations = [];

  const collectionsToDiff = [
    { key: 'students', col: 'students' },
    { key: 'activities', col: 'activities' },
    { key: 'criteria', col: 'criteria' },
    { key: 'themes', col: 'themes' },
    { key: 'classes', col: 'classes' },
    { key: 'hotNews', col: 'hotNews' },
    { key: 'auditLogs', col: 'auditLogs' },
    { key: 'users', col: 'users' },
  ];

  for (const { key, col } of collectionsToDiff) {
    const oldItems = oldData[key] || [];
    const newItems = newData[key] || [];
    
    const oldMap = new Map(oldItems.map(i => [i.id || i.month, i]));
    const newMap = new Map(newItems.map(i => [i.id || i.month, i]));

    for (const [id, newItem] of newMap.entries()) {
      const oldItem = oldMap.get(id);
      if (!oldItem || JSON.stringify(oldItem) !== JSON.stringify(newItem)) {
        operations.push({ type: 'set', col, id: String(id), data: newItem });
      }
    }

    for (const id of oldMap.keys()) {
      if (!newMap.has(id)) {
        operations.push({ type: 'delete', col, id: String(id) });
      }
    }
  }

  // Handle singletons
  if (JSON.stringify(oldData.classInfo) !== JSON.stringify(newData.classInfo)) {
    operations.push({ type: 'set', col: 'classInfo', id: 'main', data: newData.classInfo });
  }
  if (JSON.stringify(oldData.publicPermissions) !== JSON.stringify(newData.publicPermissions)) {
    operations.push({ type: 'set', col: 'publicPermissions', id: 'main', data: newData.publicPermissions });
  }
  if (JSON.stringify(oldData.officerPermissions) !== JSON.stringify(newData.officerPermissions)) {
    // officerPermissions is an object mapping studentId -> perm
    const oldPerms = oldData.officerPermissions || {};
    const newPerms = newData.officerPermissions || {};
    for (const [id, perm] of Object.entries(newPerms)) {
      if (JSON.stringify(oldPerms[id]) !== JSON.stringify(perm)) {
         operations.push({ type: 'set', col: 'officerPermissions', id: String(id), data: perm });
      }
    }
    for (const id of Object.keys(oldPerms)) {
      if (!newPerms[id]) {
         operations.push({ type: 'delete', col: 'officerPermissions', id: String(id) });
      }
    }
  }

    if (oldData.pageViews !== newData.pageViews) {
    operations.push({ type: 'set', col: 'system', id: 'stats', data: { pageViews: newData.pageViews || 0 } });
  }
  return operations;
}
