/**
 * 演示文件：使用百度首页（公开页面）展示 Playwright 主要功能
 * 涵盖：Locator 各种定位方式、断言、交互、截图、网络拦截、JS 执行、软断言、test.step 等
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOTS_DIR = path.resolve(__dirname, '../screenshots');

// ─────────────────────────────────────────────
// Hooks：每条用例前共享逻辑
// ─────────────────────────────────────────────
test.beforeEach(async ({ page }) => {
  await page.goto('https://www.baidu.com', { waitUntil: 'domcontentloaded' });
});

// ─────────────────────────────────────────────
// 用例 1：页面基础断言
// ─────────────────────────────────────────────
test('01 - 页面基础断言：标题 / URL / viewport', async ({ page }) => {
  await expect(page).toHaveTitle(/百度/);
  await expect(page).toHaveURL(/baidu\.com/);

  const ua = await page.evaluate(() => navigator.userAgent);
  console.log('UA:', ua);

  const size = page.viewportSize();
  expect(size?.width).toBeGreaterThan(0);
  console.log('Viewport:', size);
});

// ─────────────────────────────────────────────
// 用例 2：各种 Locator 定位策略
// ─────────────────────────────────────────────
test('02 - Locator 各种定位方式', async ({ page }) => {
  // ① getByRole：语义化定位按钮
  const searchBtn = page.getByRole('button', { name: '百度一下' });
  await expect(searchBtn).toBeVisible();

  // ② locator(CSS)：经典 CSS 选择器
  const searchInput = page.locator('#kw');
  await expect(searchInput).toBeVisible();

  // ③ locator(XPath)：XPath 选择器
  const logo = page.locator('xpath=//div[@id="lg"]//img');
  await expect(logo).toBeVisible();

  // ④ getByText：按可见文字定位
  const newsLink = page.getByText('新闻', { exact: true });
  await expect(newsLink.first()).toBeVisible();

  // ⑤ locator 链式 + filter：在区域内过滤含文字的元素
  const filteredLink = page
    .locator('#s-top-left')
    .locator('a')
    .filter({ hasText: '新闻' });
  await expect(filteredLink.first()).toBeVisible();

  // ⑥ nth / first / count 访问列表
  const allTopLinks = page.locator('#s-top-left a');
  const count = await allTopLinks.count();
  expect(count).toBeGreaterThan(0);
  console.log('顶部导航链接数量:', count);
  await expect(allTopLinks.first()).toBeVisible();
});

// ─────────────────────────────────────────────
// 用例 3：用户交互（输入 / 点击 / 键盘）
// ─────────────────────────────────────────────
test('03 - 用户交互：搜索流程', async ({ page }) => {
  const searchBox = page.locator('#kw');

  // fill：清空后填入
  await searchBox.fill('Playwright 自动化测试');
  await expect(searchBox).toHaveValue('Playwright 自动化测试');

  // 追加输入（type 是逐字符模拟键盘）
  await searchBox.press('End');
  await page.keyboard.type(' 2024');
  await expect(searchBox).toHaveValue('Playwright 自动化测试 2024');

  // 清空后重新输入，用 keyboard.press('Enter') 提交
  await searchBox.fill('Playwright');
  await page.keyboard.press('Enter');

  await page.waitForURL(/wd=Playwright/);
  await expect(page).toHaveTitle(/Playwright/);
});

// ─────────────────────────────────────────────
// 用例 4：元素属性断言
// ─────────────────────────────────────────────
test('04 - 元素属性断言', async ({ page }) => {
  const searchInput = page.locator('#kw');

  // 断言 name 属性
  await expect(searchInput).toHaveAttribute('name', 'wd');

  // 获取并打印 autocomplete 属性
  const autocomplete = await searchInput.getAttribute('autocomplete');
  console.log('autocomplete 属性:', autocomplete);

  // 断言搜索按钮可用
  const searchBtn = page.locator('#su');
  await expect(searchBtn).toBeEnabled();

  // 断言 Logo 图片存在且有 src
  const logoImg = page.locator('#lg img').or(page.locator('#s_lg_img'));
  if (await logoImg.count() > 0) {
    const src = await logoImg.first().getAttribute('src');
    console.log('Logo src:', src);
    expect(src).toBeTruthy();
  }
});

// ─────────────────────────────────────────────
// 用例 5：软断言（Soft Assertion）
// ─────────────────────────────────────────────
test('05 - 软断言：多检查点不因单个失败中断', async ({ page }) => {
  // 软断言失败后继续执行后续断言，最终汇总报错
  await expect.soft(page).toHaveTitle(/百度/);
  await expect.soft(page.locator('#kw')).toBeVisible();
  await expect.soft(page.locator('#su')).toBeEnabled();
  await expect.soft(page.locator('#s-top-left')).toBeVisible();
  // 取消注释下行可体验软断言失败效果（不会中断用例）：
  // await expect.soft(page.locator('#this-does-not-exist')).toBeVisible();
});

// ─────────────────────────────────────────────
// 用例 6：test.step 分步骤组织
// ─────────────────────────────────────────────
test('06 - test.step 分步骤展示', async ({ page }) => {
  await test.step('验证首页标题', async () => {
    await expect(page).toHaveTitle(/百度/);
  });

  await test.step('输入搜索关键词', async () => {
    await page.locator('#kw').fill('test.step 演示');
    await expect(page.locator('#kw')).toHaveValue('test.step 演示');
  });

  await test.step('提交搜索并验证结果页', async () => {
    await page.locator('#su').click();
    await page.waitForURL(/wd=/);
    await expect(page).toHaveURL(/wd=test/);
  });
});

// ─────────────────────────────────────────────
// 用例 7：网络拦截（page.route）
// ─────────────────────────────────────────────
test('07 - 网络拦截：屏蔽广告并修改请求', async ({ page }) => {
  // 拦截广告相关请求，直接 abort
  await page.route('**/*cpro*', route => route.abort());
  await page.route('**/*adspot*', route => route.abort());

  // 拦截并修改某个请求的 headers（演示 continue + 修改）
  await page.route('**/*.js', async route => {
    const headers = { ...route.request().headers(), 'x-custom-header': 'playwright-demo' };
    await route.continue({ headers });
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/百度/);
  await expect(page.locator('#kw')).toBeVisible();
});

// ─────────────────────────────────────────────
// 用例 8：等待网络响应（waitForResponse）
// ─────────────────────────────────────────────
test('08 - 等待特定网络响应', async ({ page }) => {
  const searchBox = page.locator('#kw');

  // 同时启动：等待 sug 接口 + 输入触发请求（避免竞态）
  const sugResponsePromise = page.waitForResponse(
    resp => resp.url().includes('su') && resp.status() === 200,
    { timeout: 8000 }
  );

  await searchBox.fill('Playwright');

  try {
    const sugResponse = await sugResponsePromise;
    expect(sugResponse.ok()).toBe(true);
    console.log('sug 接口响应状态:', sugResponse.status(), sugResponse.url());
  } catch {
    console.log('sug 响应未在超时内触发（网络慢或接口变更），跳过');
  }
});

// ─────────────────────────────────────────────
// 用例 9：截图（页面级 + 元素级）
// ─────────────────────────────────────────────
test('09 - 截图：页面 + 元素', async ({ page }) => {
  const fullPagePath = path.join(SCREENSHOTS_DIR, 'baidu-full.png');
  const elemPath = path.join(SCREENSHOTS_DIR, 'baidu-searchbox.png');

  // 全页截图
  await page.screenshot({ path: fullPagePath, fullPage: true });

  // 元素截图（搜索框区域）
  const searchForm = page.locator('#form');
  if (await searchForm.count() > 0) {
    await searchForm.screenshot({ path: elemPath });
  }

  expect(fs.existsSync(fullPagePath)).toBe(true);
  console.log('截图保存至:', fullPagePath);
});

// ─────────────────────────────────────────────
// 用例 10：page.evaluate / page.$$eval 执行 JS
// ─────────────────────────────────────────────
test('10 - page.evaluate：执行 JS 获取页面信息', async ({ page }) => {
  // 读取 document.title
  const docTitle = await page.evaluate(() => document.title);
  expect(docTitle).toContain('百度');

  // 用 JS 修改 DOM 样式（仅当次会话有效）
  await page.evaluate(() => {
    const kw = document.querySelector('#kw') as HTMLInputElement;
    if (kw) kw.style.boxShadow = '0 0 0 3px red';
  });

  // evaluateHandle：拿到 ElementHandle，再在 Node 侧操作
  const inputHandle = await page.evaluateHandle(() => document.querySelector('#kw'));
  const tagName = await page.evaluate(el => (el as Element).tagName, inputHandle);
  expect(tagName.toLowerCase()).toBe('input');
  await inputHandle.dispose();

  // $$eval：批量处理列表，返回序列化数据
  const linkTexts: string[] = await page.$$eval(
    '#s-top-left a',
    links => links.map(a => a.textContent?.trim() ?? '').filter(Boolean)
  );
  console.log('顶部导航文字:', linkTexts);
  expect(linkTexts.length).toBeGreaterThan(0);
});

// ─────────────────────────────────────────────
// 用例 11：多 Tab（新页面）处理
// ─────────────────────────────────────────────
test('11 - 多 Tab：点击新闻链接打开新页面', async ({ page, context }) => {
  const newsLink = page
    .locator('#s-top-left a')
    .filter({ hasText: '新闻' });

  if (await newsLink.count() === 0) {
    test.skip(true, '未找到新闻链接，跳过本用例');
    return;
  }

  // Promise.all 同时监听新 tab + 点击，避免竞态
  const [newPage] = await Promise.all([
    context.waitForEvent('page'),
    newsLink.first().click(),
  ]);

  await newPage.waitForLoadState('domcontentloaded');
  const newTitle = await newPage.title();
  console.log('新 Tab 标题:', newTitle);

  await expect(newPage).toHaveURL(/news/);
  await newPage.close();

  // 确认原页面仍可操作
  await expect(page).toHaveURL(/baidu\.com/);
});

// ─────────────────────────────────────────────
// 用例 12：locator.hover + 可见性变化
// ─────────────────────────────────────────────
test('12 - hover 交互：悬停显示更多内容', async ({ page }) => {
  // 悬停百度 logo（验证 hover 不报错）
  const logo = page.locator('#lg img').or(page.locator('#s_lg_img'));
  if (await logo.count() > 0) {
    await logo.first().hover();
    console.log('Logo hover 成功');
  }

  // 悬停搜索按钮并验证仍可见
  const searchBtn = page.locator('#su');
  await searchBtn.hover();
  await expect(searchBtn).toBeVisible();
  await expect(searchBtn).toBeEnabled();
});
