import {test,expect} from '@playwright/test';
for(const viewport of [{width:390,height:844},{width:844,height:390},{width:820,height:1180},{width:1440,height:900},{width:1920,height:1080}])for(const reducedMotion of ['no-preference','reduce'] as const){
 test(`flat route selection applies reverse ${viewport.width}×${viewport.height} ${reducedMotion}`,async({page})=>{
  await page.setViewportSize(viewport);await page.emulateMedia({reducedMotion});await page.goto('play/?scenario=route-selection');
  const select=page.getByLabel('Choose patrol'),names=await select.locator('option').allTextContents();expect(names.some(name=>name.includes('About'))).toBe(false);expect(names.filter(name=>name==='blue · 122 ↔ 84 (reverse)')).toHaveLength(1);expect(names).toContain('green · 84 ↔ 26');expect(new Set(names).size).toBe(names.length);await expect(select.locator('optgroup')).toHaveCount(0);
  await select.selectOption({label:'blue · 122 ↔ 84 (reverse)'});await expect(page.locator('.move-destination')).toHaveCount(1);await expect(page.locator('.move-destination')).toHaveAttribute('data-destination','85');
  await page.locator('.public-info summary').click();await expect(page.locator('.public-info')).toContainText('84 → 85 → 86');await page.locator('.public-info summary').click();await page.getByRole('button',{name:'Log',exact:true}).click();await expect(page.getByLabel('Game log',{exact:true})).toContainText('blue patrol (reverse)');await page.getByRole('button',{name:'Close log',exact:true}).click();await page.locator('.move-destination').click();await expect(page.locator('.canonical-guard')).toHaveAttribute('data-motion-state',/^85/);
 });
}
