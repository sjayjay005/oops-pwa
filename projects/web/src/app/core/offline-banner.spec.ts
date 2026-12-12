import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineBanner } from './offline-banner';

function setOnline(value: boolean): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
}

describe('OfflineBanner', () => {
  let fixture: ComponentFixture<OfflineBanner>;

  async function build(): Promise<void> {
    await TestBed.configureTestingModule({ imports: [OfflineBanner] }).compileComponents();
    fixture = TestBed.createComponent(OfflineBanner);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('says nothing while there is a signal', async () => {
    setOnline(true);
    await build();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('warns as soon as the signal goes, without waiting for a reload', async () => {
    setOnline(true);
    await build();

    setOnline(false);
    dispatchEvent(new Event('offline'));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No signal');
  });

  it('says that what is on screen is stale, not that it is broken', async () => {
    setOnline(false);
    await build();

    const said = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(said).toContain('last thing Oops saw');
    expect(said).toContain('will stick');
  });

  it('clears itself when the signal returns', async () => {
    setOnline(false);
    await build();

    setOnline(true);
    dispatchEvent(new Event('online'));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });
});
