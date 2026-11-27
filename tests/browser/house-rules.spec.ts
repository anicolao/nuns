import {test,expect} from '@playwright/test';
const sizes=[{width:390,height:844},{width:844,height:390},{width:820,height:1180},{width:1440,height:900},{width:1920,height:1080}];
for(const viewport of sizes)for(const reducedMotion of ['no-preference','reduce'] as const){
 test(`automatic single noise token ${viewport.width}×${viewport.height} ${reducedMotion}`,async({page})=>{
  await page.setViewportSize(viewport);await page.emulateMedia({reducedMotion});await page.goto('play/?scenario=noise-fork');await page.getByRole('button',{name:'Listen with Abbess',exact:true}).click();await page.getByRole('button',{name:'Resolve hearing',exact:true}).click();await expect(page.locator('.live-clue')).toHaveCount(1);await expect(page.locator('.live-clue')).toHaveAttribute('aria-label',/Noise at 7 toward (8|14)$/);
 });
 test(`protected recovery and ordinary noise check ${viewport.width}×${viewport.height} ${reducedMotion}`,async({page})=>{
  await page.setViewportSize(viewport);await page.emulateMedia({reducedMotion});await page.goto('play/?scenario=recovery');await page.getByRole('button',{name:'Plan route with Walk',exact:true}).click();for(const dot of [23,43,42])await page.getByRole('button',{name:`Plan step to ${dot}`,exact:true}).click();await page.getByRole('button',{name:'Commit movement',exact:true}).click();await expect(page.locator('.live-novice.caught')).toHaveAttribute('aria-label','Celeste private position at 42');await expect(page.getByRole('button',{name:'Roll for noise',exact:true})).toHaveCount(0);
  await page.goto('play/?scenario=recovery');await page.getByRole('button',{name:'Choose Run',exact:true}).click();await page.getByRole('button',{name:'Plan route with Run',exact:true}).click();await page.getByRole('button',{name:'Plan step to 23',exact:true}).click();await page.getByRole('button',{name:'Commit movement',exact:true}).click();await expect(page.locator('.live-novice.caught')).toHaveCount(0);await page.getByRole('button',{name:'Roll for noise',exact:true}).click();await page.getByRole('button',{name:'Resolve hearing',exact:true}).click();await expect(page.locator('.live-clue')).toHaveCount(0);
 });
}
test('chosen routes only highlight the hovered guard and clear on pointer exit',async({page})=>{
 await page.goto('play/?scenario=novice');await page.getByRole('button',{name:'Plan route with Sneak',exact:true}).click();await expect(page.locator('.public-patrol')).toHaveCount(0);
 await page.getByRole('img',{name:'Abbess patrol preview',exact:true}).hover();await expect(page.locator('.public-patrol')).toHaveCount(1);await expect(page.locator('.public-patrol')).toHaveAttribute('data-guard','abbess');await page.mouse.move(2,2);await expect(page.locator('.public-patrol')).toHaveCount(0);
 await page.getByRole('button',{name:'Prioress patrol preview',exact:true}).focus();await expect(page.locator('.public-patrol')).toHaveAttribute('data-guard','prioress');await page.getByRole('button',{name:'Log',exact:true}).focus();await expect(page.locator('.public-patrol')).toHaveCount(0);
});
test('all eight wish illustrations are delivered as generated raster assets',async({page})=>{
 const names=['brandy','birthday-cake','dark-magic-book','vices-book','insomnia-medicine','balance-medicine','mothers-letter','lovers-letter'];for(const [i,name] of names.entries()){const response=await page.request.get(`art/moonlit/wishes/${i+1}-${name}.webp`);expect(response.ok()).toBe(true);expect(response.headers()['content-type']).toContain('image/webp');expect((await response.body()).length).toBeGreaterThan(20000);}
});
