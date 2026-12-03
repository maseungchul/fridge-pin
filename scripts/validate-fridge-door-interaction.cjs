/**
 * @file
 * 재료 검색 결과가 홈의 보관 위치 또는 위치 미지정 목록으로 연결되는지 검증한다.
 * 홈 도면에서 선택한 칸으로 재료를 가져오는 저장 경로도 검증한다.
 */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createSourceLoader, loadSource } = require('./helpers/load-source.cjs');
const { createRenderer } = require('./helpers/render-source.cjs');

const { changeDraftDoorCount, createRefrigeratorDraft, removeDraftRow } = loadSource('src/features/fridge/model/fridgeLayout');
const { defaultTranslate } = loadSource('src/i18n/translations');
const { getAppTheme } = loadSource('src/theme/tokens');
const viewport = { x: 0, y: 0, width: 375, height: 700 };

function find(node, matches) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const result = find(child, matches);
      if (result) return result;
    }
  }
  if (!node?.props) return undefined;
  return matches(node) ? node : find(node.props.children, matches);
}

const byType = type => node => node.type === type;
const measure = ({ x, y, width, height }) => ({ measureInWindow: callback => callback(x, y, width, height) });

function createFixture({ hasRefrigerator = true } = {}) {
  const { hooks, mount } = createRenderer();
  const refrigerator = { ...createRefrigeratorDraft(), id: 'fridge' };
  const body = refrigerator.rows[0].compartments[0];
  const slot = Object.assign(body.slots[0], { id: 'split-slot', drawerCount: 2 });
  const milk = { id: 'milk', name: '딸기우유', quantity: '1개', slotId: slot.id, drawerNumber: 1, expirationDate: null };
  const unassigned = { ...milk, id: 'unassigned', name: '두유' };
  const purchasedItems = ['우유', '달걀'].map((name, index) => ({
    id: String(index), name, quantity: '1개', memo: null, purchasedAt: '2026-11-26T00:00:00.000Z',
  }));
  const db = { async getAllAsync() { return purchasedItems; } };
  const moveQueue = { ingredientIds: [], retain() {}, remove(id) {
    moveQueue.ingredientIds = moveQueue.ingredientIds.filter(item => item !== id);
  } };
  const ingredientsDb = {
    async getIngredients() { return [milk]; },
    async getUnassignedIngredients() { return [unassigned]; },
    async getIngredientsByPosition() { return []; },
    async moveIngredients() { throw new Error('기대하지 않은 이동'); },
    async assignIngredients() { throw new Error('기대하지 않은 위치 지정'); },
    async getConsumedIngredient() { return null; },
    async restoreConsumedIngredient() { throw new Error('기대하지 않은 복구'); },
  };
  const alerts = [];
  const subscription = { remove() {} };
  const load = createSourceLoader({
    react: hooks,
    'react-native': {
      View: 'View', Pressable: 'Pressable', Text: 'Text', TextInput: 'TextInput', FlatList: 'FlatList', SectionList: 'SectionList', Modal: 'Modal',
      ScrollView: 'ScrollView', ActivityIndicator: 'ActivityIndicator', KeyboardAvoidingView: 'KeyboardAvoidingView',
      Animated: {
        View: 'Animated.View', ScrollView: 'Animated.ScrollView',
        timing: () => ({ start: onEnd => onEnd?.({ finished: true }), stop() {} }),
      },
      useAnimatedValue: initial => hooks.useState(() => ({ value: initial,
        setValue(value) { this.value = value; }, interpolate: value => value,
      }))[0],
      StyleSheet: { create: styles => styles, hairlineWidth: 1, absoluteFill: {} },
      AppState: { addEventListener: () => subscription }, BackHandler: { addEventListener: () => subscription },
      Alert: { alert: (...args) => alerts.push(args) },
      Platform: { OS: 'android' }, Keyboard: { dismiss() {} },
      useWindowDimensions: () => ({ ...viewport, fontScale: 1 }),
    },
    '@expo/ui/community/masked-view': { MaskedView: 'MaskedView' },
    '@gorhom/bottom-sheet': { BottomSheetFlatList: 'BottomSheetFlatList', BottomSheetSectionList: 'BottomSheetSectionList' },
    '@react-navigation/native': {
      useFocusEffect: effect => hooks.useEffect(effect, [effect]), usePreventRemove() {},
    },
    'react-native-safe-area-context': {
      SafeAreaProvider: 'SafeAreaProvider', SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    },
    expo: {},
    'expo-image': { Image: 'Image' },
    'expo-sqlite': { useSQLiteContext: () => db },
    'expo-sqlite/kv-store': { async getItemAsync() { return null; } },
    '@/db/refrigeratorRepository': {
      async getRefrigerator() { return hasRefrigerator ? refrigerator : null; },
      async getRefrigeratorSummary() { return hasRefrigerator ? { id: refrigerator.id } : null; },
    },
    '@/db/ingredientRepository': ingredientsDb,
    '@/db/ingredientTagRepository': { async getSearchableIngredientTags() {
      return [{ id: 'tag', name: '아침', ingredientId: milk.id }];
    } },
    '@/theme/ThemeProvider': { useAppTheme: () => ({ ...getAppTheme('light'), mode: 'light' }) },
    '@/i18n/LanguageProvider': { useTranslation: () => ({ t: defaultTranslate }) },
    '@/components/FeedbackPressable': { FeedbackPressable: 'FeedbackPressable' },
    '@/components/PrimaryButton': { PrimaryButton: 'PrimaryButton' },
    '@/components/Toast': { Toast: 'Toast' },
    '@/components/ToastProvider': { useToast: () => () => {} },
    '@/features/fridge/components/FridgeIngredientLegend': { FridgeIngredientLegend: 'FridgeIngredientLegend' },
    '@/features/ingredient/components/BottomSheet': { BottomSheet: 'BottomSheet' },
    '@/features/ingredient/components/IngredientMoveQueueSheet': { IngredientMoveQueueSheet: 'IngredientMoveQueueSheet' },
    '@/features/ingredient/IngredientMoveQueueProvider': { useIngredientMoveQueue: () => moveQueue },
    '@/screens/ConsumedIngredientsScreen': { ConsumedIngredientsScreen: 'ConsumedIngredientsScreen' },
  });

  const { HomeScreen } = load('src/screens/HomeScreen');
  const { IngredientSearchScreen } = load('src/screens/IngredientSearchScreen');
  const { IngredientRestoreScreen } = load('src/screens/IngredientRestoreScreen');
  const { ShoppingScreen } = load('src/screens/ShoppingScreen');
  const { IconChipTabs } = load('src/components/IconChipTabs');
  const { SelectionToolbarButton } = load('src/components/SelectionToolbar');
  const { IngredientListSheet } = load('src/features/ingredient/components/IngredientListSheet');
  const { IngredientMoveQueueList } = load('src/features/ingredient/components/IngredientMoveQueueList');
  const { PurchasedItemPicker } = load('src/features/shopping/components/PurchasedItemPicker');
  const { FridgeFocusView, FridgeInteriorMap, getFridgeFocusGeometry } = load('src/features/fridge/components/FridgeInteriorMap');
  const shopping = load('src/db/shoppingRepository');
  return { body, slot, milk, unassigned, purchasedItems, moveQueue, ingredientsDb, alerts, mount, HomeScreen, IngredientSearchScreen, IngredientRestoreScreen,
    ShoppingScreen, IconChipTabs, SelectionToolbarButton, IngredientListSheet, IngredientMoveQueueList, PurchasedItemPicker,
    FridgeFocusView, FridgeInteriorMap, getFridgeFocusGeometry, shopping };
}

test('양문형의 한 칸 본체는 넓게 표시하고 도어포켓은 가로로 스크롤할 수 있다', () => {
  const { getFridgeFocusGeometry } = createFixture();
  const draft = createRefrigeratorDraft();
  const singleDoor = removeDraftRow(draft, draft.rows[1].id);
  const row = singleDoor.rows[0];
  const twoDoor = changeDraftDoorCount(singleDoor, row.id, 1);
  const areaId = row.compartments[0].id;
  const target = { areaId, returnAreaId: areaId, canvas: { x: 52, y: 100, width: 270, height: 540 } };
  const sizeViewport = { width: viewport.width, height: 500 };

  for (const { id } of twoDoor.rows[0].compartments) {
    const opened = getFridgeFocusGeometry(twoDoor, { ...target, areaId: id }, viewport, sizeViewport, true);
    const bodyLeft = opened.focusedLeft + opened.body.left;
    const pocket = opened.pockets[0].frame;
    const pocketLeft = opened.focusedLeft + pocket.left;
    assert.ok(Math.abs(opened.height - 436) < 0.01);
    assert.equal(opened.body.width, opened.height / 2);
    assert.ok(bodyLeft >= 0 && bodyLeft + opened.body.width <= viewport.width);
    assert.equal(pocket.height, opened.height);
    assert.ok(pocketLeft < 0 || pocketLeft + pocket.width > viewport.width);
    assert.ok(opened.scrollable);

    // 홈에서는 폭과 중앙을 유지하고 도구 버튼 위의 공간까지만 늘어난다.
    const lowerSpace = viewport.height - opened.focusedTop - opened.contentHeight;
    for (const [toolbarHeight, expectedExtension] of [[lowerSpace - 60, 48], [lowerSpace - 10, 10], [lowerSpace + 10, 0]]) {
      const home = getFridgeFocusGeometry(twoDoor, { ...target, areaId: id }, viewport, sizeViewport, true, toolbarHeight);
      assert.ok(Math.abs(opened.focusedTop - home.focusedTop - expectedExtension) < 0.01);
      assert.equal(home.body.width, opened.body.width);
      assert.ok(Math.abs(home.body.height - opened.body.height - expectedExtension * 2) < 0.01);
      assert.equal(home.pockets[0].frame.height, home.body.height);
    }
  }

  const oneDoor = getFridgeFocusGeometry(singleDoor, { ...target, canvas: { ...target.canvas, width: 135 } }, viewport, sizeViewport, true);
  const twoRows = { ...twoDoor, rows: [twoDoor.rows[0], draft.rows[1]] };
  const twoRowsOpened = getFridgeFocusGeometry(twoRows, target, viewport, sizeViewport, true, 60);
  const twoRowsWithoutExtension = getFridgeFocusGeometry(twoRows, target, viewport, sizeViewport, true);
  assert.equal(twoRowsOpened.height, twoRowsWithoutExtension.height);
  const body = twoDoor.rows[0].compartments[0];
  body.slots.push({ ...body.slots[0] });
  const twoRowsTwoSlots = getFridgeFocusGeometry(twoRows, target, viewport, sizeViewport, true);
  assert.equal(twoRowsOpened.body.width, twoRowsTwoSlots.body.width);
  assert.equal(twoRowsOpened.height, twoRowsTwoSlots.height);
  const twoSlots = getFridgeFocusGeometry(twoDoor, target, viewport, sizeViewport, true);
  assert.equal(oneDoor.body.width, twoSlots.body.width);
  assert.equal(oneDoor.height, twoSlots.height);
  assert.equal(twoSlots.scrollable, false);
});

const waitForLoad = () => new Promise(setImmediate);

async function selectSearchResult(t, fixture, query, expectedResult) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  const search = fixture.mount(t, fixture.IngredientSearchScreen, {
    navigation: { goBack: () => events.push('back') },
    onSelectIngredient: id => events.push(id),
  });
  await waitForLoad();
  const searchBar = find(search.render(), node => typeof node.props?.onChangeText === 'function');
  searchBar.props.onChangeText(query);
  assert.equal(find(search.render(), byType('SectionList')), undefined);
  t.mock.timers.tick(250);
  const list = find(search.render(), byType('SectionList')).props;
  const results = list.sections.flatMap(section => section.data);
  assert.equal(list.stickySectionHeadersEnabled, true);
  assert.deepEqual(results.map(result => result.ingredient.id), [expectedResult.id]);
  find(list.renderItem({ item: results[0] }), byType('FeedbackPressable')).props.onPress();
  assert.deepEqual(events, [expectedResult.id]);
  return events[0];
}

async function openHome(t, fixture, ingredientId, props = {}) {
  const home = fixture.mount(t, fixture.HomeScreen, {
    navigation: {},
    takeIngredientFormResult: () => null,
    takeIngredientSearchResult: () => ingredientId,
    importRequest: null,
    onImportRequestChange() {},
    ...props,
  });
  await waitForLoad();
  home.render();
  return home;
}

test('태그 검색에서 선택한 재료의 최신 좌우 위치를 홈에서 열고 강조한다', async t => {
  const fixture = createFixture();
  const id = await selectSearchResult(t, fixture, '# 아침', fixture.milk);
  fixture.milk.drawerNumber = 2;
  const home = await openHome(t, fixture, id);
  const view = find(home.tree, node => node.type === 'View' && node.props.ref && node.props.onLayout);
  view.props.ref.current = measure(viewport);

  const map = fixture.mount(t, fixture.FridgeInteriorMap, find(home.tree, byType(fixture.FridgeInteriorMap)).props);
  const canvas = find(map.tree, node => node.type === 'View' && node.props.ref);
  canvas.props.ref.current = measure({ x: 52, y: 130, width: 270, height: 540 });
  map.tree.props.onLayout({ nativeEvent: { layout: viewport } });
  map.render();

  const focus = () => find(home.render(), byType(fixture.FridgeFocusView)).props;
  assert.equal(focus().target.areaId, fixture.body.id);
  assert.equal(focus().selectedPositionId, fixture.slot.id + '-right');
  focus().onPhaseChange('open');
  assert.equal(focus().markedPositionId, fixture.slot.id + '-right');

  find(home.tree, byType(fixture.FridgeInteriorMap)).props.onCanvasOffsetChange(20);
  focus().onClose();
  assert.equal(focus().phase, 'closing');
  assert.equal(focus().target.canvas.y, 130 - 20);
  focus().onPhaseChange('closed');
  assert.equal(find(home.render(), byType(fixture.FridgeFocusView)), undefined);
  assert.equal(find(home.tree, byType(fixture.FridgeInteriorMap)).props.selectedAreaId, fixture.body.id);
});

test('이름 검색에서 위치 미지정 재료를 선택하면 홈에서 재배치할 목록을 연다', async t => {
  const fixture = createFixture();
  const id = await selectSearchResult(t, fixture, ' 두유 ', fixture.unassigned);
  const onImportRequestChange = t.mock.fn();
  const home = await openHome(t, fixture, id, { onImportRequestChange });
  const sheet = find(home.tree, byType('IngredientMoveQueueSheet')).props;
  assert.deepEqual(sheet.ingredients.map(item => item.id), [id]);
  sheet.onAssign([id]);
  assert.deepEqual(onImportRequestChange.mock.calls[0].arguments, [{ source: 'unassigned', ids: [id] }]);
});

function selectSlot(fixture, screen, direction) {
  const view = find(screen.tree, node => node.type === 'View' && node.props.ref && node.props.onLayout);
  view.props.ref.current = measure(viewport);
  find(screen.tree, byType(fixture.FridgeInteriorMap)).props.onFocus({
    areaId: fixture.body.id, returnAreaId: fixture.body.id, canvas: viewport,
  });
  const focus = () => find(screen.render(), byType(fixture.FridgeFocusView)).props;
  focus().onPhaseChange('open');
  return focus().onSelectSlot(fixture.body.id, 0, `${fixture.slot.id}-${direction}`);
}

function openSlot(t, fixture, home, direction = 'right') {
  selectSlot(fixture, home, direction);
  return fixture.mount(t, fixture.IngredientListSheet, find(home.render(), byType(fixture.IngredientListSheet)).props);
}

function importAction(sheet) {
  return find(sheet.render(), node =>
    node.props.accessibilityLabel === defaultTranslate('ingredient.importHere')).props;
}

function confirmPlacement(fixture) {
  const [title, message, buttons] = fixture.alerts.at(-1);
  assert.equal(title, defaultTranslate('ingredient.confirmPlacement'));
  assert.match(message, / › /);
  return buttons.find(button => button.text === defaultTranslate('ingredient.confirmPlacementAction')).onPress();
}

test('홈 이동 대기 목록에서 고른 재료만 도면에서 선택한 칸으로 바로 이동한다', async t => {
  const fixture = createFixture();
  const otherQueued = { ...fixture.milk, id: 'other-queued' };
  fixture.moveQueue.ingredientIds = [fixture.milk.id, otherQueued.id];
  t.mock.method(fixture.ingredientsDb, 'getIngredients', async () => [fixture.milk, otherQueued]);
  const move = t.mock.method(fixture.ingredientsDb, 'moveIngredients', async (_db, items, position) =>
    items.map(item => ({ ...item, ...position })));
  const onImportRequestChange = t.mock.fn();
  const home = await openHome(t, fixture, undefined, { onImportRequestChange });
  find(home.tree, node => node.props.accessibilityLabel === defaultTranslate('queue.open')).props.onPress();
  const queue = find(home.render(), byType('IngredientMoveQueueSheet')).props;
  assert.deepEqual(queue.ingredients.map(item => item.id), [fixture.milk.id, otherQueued.id]);
  queue.onClose();
  queue.onAssign([fixture.milk.id]);
  const [importRequest] = onImportRequestChange.mock.calls[0].arguments;
  assert.deepEqual(importRequest, { source: 'queue', ids: [fixture.milk.id] });

  const choosingHome = await openHome(t, fixture, undefined, { importRequest, onImportRequestChange });
  selectSlot(fixture, choosingHome, 'right');
  assert.equal(move.mock.callCount(), 0);
  fixture.alerts.at(-1)[2].find(button => button.style === 'cancel').onPress();
  assert.equal(onImportRequestChange.mock.callCount(), 1);
  selectSlot(fixture, choosingHome, 'right');
  await confirmPlacement(fixture);
  assert.equal(move.mock.callCount(), 1);
  const [, movedItems, position] = move.mock.calls[0].arguments;
  assert.deepEqual(movedItems.map(item => item.id), [fixture.milk.id]);
  assert.deepEqual(position, { slotId: fixture.slot.id, drawerNumber: 2 });
  assert.deepEqual(fixture.moveQueue.ingredientIds, [otherQueued.id]);
  assert.deepEqual(onImportRequestChange.mock.calls[1].arguments, [null]);
  assert.equal(find(choosingHome.render(), byType(fixture.IngredientListSheet)), undefined);
});

test('장보기에서 고른 구매 완료 품목을 홈의 분할 칸에 한 번만 등록한다', async t => {
  const fixture = createFixture();
  const register = t.mock.method(fixture.shopping, 'registerPurchasedIngredients', async () => []);
  const navigate = t.mock.fn();
  const onRequestIngredientImport = t.mock.fn();
  let shoppingActions;
  const shopping = fixture.mount(t, fixture.ShoppingScreen, {
    navigation: { navigate, addListener() {} }, onRequestIngredientImport,
    onSelectionModeChange: actions => { shoppingActions = actions; },
  });
  await waitForLoad();
  find(shopping.render(), byType(fixture.IconChipTabs)).props.onChange('purchased');
  const select = key => find(shopping.render(), node => node.props.accessibilityLabel === defaultTranslate(key)).props.onPress();
  select('ingredient.select');
  select('ingredient.selectAll');
  shopping.render();
  assert.equal(shoppingActions.registrationDisabled, false);
  shoppingActions.onRegister();
  assert.deepEqual(navigate.mock.calls[0].arguments, ['Home']);

  const importRequest = onRequestIngredientImport.mock.calls[0].arguments[0];
  const home = await openHome(t, fixture, undefined, { importRequest });
  selectSlot(fixture, home, 'left');
  assert.equal(register.mock.callCount(), 0);
  await confirmPlacement(fixture);
  assert.equal(register.mock.callCount(), 1);
  const [, registrations, position] = register.mock.calls[0].arguments;
  assert.deepEqual(registrations.map(({ item }) => item.id), fixture.purchasedItems.map(item => item.id));
  assert.deepEqual(position, { slotId: fixture.slot.id, drawerNumber: 1 });
  assert.equal(find(home.render(), byType(fixture.IngredientListSheet)), undefined);
});

test('냉장고가 없으면 구매 완료 선택 모드에서 재료 등록만 막고 안내한다', async t => {
  const fixture = createFixture({ hasRefrigerator: false });
  const navigate = t.mock.fn();
  const onRequestIngredientImport = t.mock.fn();
  let shoppingActions;
  const shopping = fixture.mount(t, fixture.ShoppingScreen, {
    navigation: { navigate, addListener() {} }, onRequestIngredientImport,
    onSelectionModeChange: actions => { shoppingActions = actions; },
  });
  await waitForLoad();
  const guide = node => node.props.children === defaultTranslate('shopping.registrationRequiresFridge');
  const select = key => find(shopping.render(), node => node.props.accessibilityLabel === defaultTranslate(key)).props.onPress();
  assert.equal(find(shopping.render(), guide), undefined);
  find(shopping.render(), byType(fixture.IconChipTabs)).props.onChange('purchased');
  assert.equal(find(shopping.render(), guide), undefined);
  select('ingredient.select');
  assert.ok(find(shopping.render(), guide));
  select('ingredient.selectAll');
  shopping.render();
  assert.equal(shoppingActions.disabled, false);
  assert.equal(shoppingActions.registrationDisabled, true);
  shoppingActions.onRegister();
  assert.equal(onRequestIngredientImport.mock.callCount(), 0);
  assert.equal(navigate.mock.callCount(), 0);
  select('ingredient.cancelSelection');
  assert.equal(find(shopping.render(), guide), undefined);
});

test('위치 미지정에서 고른 재료를 도면의 칸에 바로 배치한다', async t => {
  const fixture = createFixture();
  const assign = t.mock.method(fixture.ingredientsDb, 'assignIngredients', async () => {});
  const onImportRequestChange = t.mock.fn();
  const ids = [fixture.unassigned.id];
  const home = await openHome(t, fixture, undefined, { importRequest: { source: 'unassigned', ids }, onImportRequestChange });
  selectSlot(fixture, home, 'right');
  assert.equal(assign.mock.callCount(), 0);
  await confirmPlacement(fixture);
  assert.equal(assign.mock.callCount(), 1);
  assert.deepEqual(assign.mock.calls[0].arguments.slice(1), [ids, { slotId: fixture.slot.id, drawerNumber: 2 }]);
  assert.deepEqual(onImportRequestChange.mock.calls[0].arguments, [null]);
  assert.equal(find(home.render(), byType(fixture.IngredientListSheet)), undefined);
});

test('한 칸으로 가져올 이동 대기·위치 미지정 재료를 각각 선택해 저장한다', async t => {
  const fixture = createFixture();
  const otherQueued = { ...fixture.milk, id: 'other-queued' };
  const otherUnassigned = { ...fixture.unassigned, id: 'other-unassigned' };
  fixture.moveQueue.ingredientIds = [fixture.milk.id, otherQueued.id];
  t.mock.method(fixture.ingredientsDb, 'getIngredients', async () => [fixture.milk, otherQueued]);
  t.mock.method(fixture.ingredientsDb, 'getUnassignedIngredients', async () => [fixture.unassigned, otherUnassigned]);
  const move = t.mock.method(fixture.ingredientsDb, 'moveIngredients', async (_db, items, position) =>
    items.map(item => ({ ...item, ...position })));
  const assign = t.mock.method(fixture.ingredientsDb, 'assignIngredients', async () => {});
  const home = await openHome(t, fixture);
  const sheet = openSlot(t, fixture, home);
  const openImport = () => find(find(sheet.render(), byType('BottomSheet')).props.header, node =>
    node.props.accessibilityLabel === defaultTranslate('ingredient.import')).props.onPress();
  const selectImportItem = id => find(sheet.render(), byType(fixture.IngredientMoveQueueList)).props.selection.toggleItem(id);

  openImport();
  const modal = () => find(sheet.render(), byType('Modal'));
  assert.equal(modal().props.presentationStyle, 'fullScreen');
  const cancel = find(modal(), node => node.props.accessibilityLabel === defaultTranslate('common.cancel'));
  cancel.props.onPress();
  assert.equal(modal().props.visible, false);
  openImport();
  assert.equal(importAction(sheet).disabled, true);
  selectImportItem(fixture.milk.id);
  await importAction(sheet).onPress();
  const [, movedItems, movePosition] = move.mock.calls[0].arguments;
  assert.deepEqual(movedItems.map(item => item.id), [fixture.milk.id]);
  assert.deepEqual(fixture.moveQueue.ingredientIds, [otherQueued.id]);
  assert.deepEqual(movePosition, { slotId: fixture.slot.id, drawerNumber: 2 });

  openImport();
  find(sheet.render(), byType(fixture.IconChipTabs)).props.onChange('unassigned');
  selectImportItem(fixture.unassigned.id);
  await importAction(sheet).onPress();
  const [, assignedIds, assignPosition] = assign.mock.calls[0].arguments;
  assert.deepEqual(assignedIds, [fixture.unassigned.id]);
  assert.deepEqual(assignPosition, movePosition);
  const updated = find(home.render(), byType(fixture.IngredientListSheet)).props;
  assert.deepEqual(updated.unassignedIngredients.map(item => item.id), [otherUnassigned.id]);
  assert.equal(updated.allIngredients.find(item => item.id === fixture.unassigned.id).drawerNumber, 2);
});

test('소비 완료 재료의 새 위치 복구는 별도 화면에서 계속 처리한다', async t => {
  const fixture = createFixture();
  const record = { ...fixture.milk, consumedAt: '2026-11-26T00:00:00.000Z' };
  t.mock.method(fixture.ingredientsDb, 'getConsumedIngredient', async () => record);
  const restore = t.mock.method(fixture.ingredientsDb, 'restoreConsumedIngredient', async () => record);
  const goBack = t.mock.fn();
  const screen = fixture.mount(t, fixture.IngredientRestoreScreen, {
    route: { params: { id: record.id, consumedAt: record.consumedAt } }, navigation: { goBack },
  });
  await waitForLoad();
  const button = () => find(screen.render(), node => node.props.label === defaultTranslate('consumed.restoreHere')).props;
  assert.equal(button().disabled, true);
  selectSlot(fixture, screen, 'right');
  assert.equal(button().disabled, false);
  await button().onPress();
  const [, restoredRecord, position] = restore.mock.calls[0].arguments;
  assert.equal(restoredRecord.id, record.id);
  assert.deepEqual(position, { slotId: fixture.slot.id, drawerNumber: 2 });
  fixture.alerts[0][2][0].onPress();
  assert.equal(goBack.mock.callCount(), 1);
});
