import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Loader } from './loader';

describe('Loader', () => {
  let fixture: ComponentFixture<Loader>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Loader] }).compileComponents();
    fixture = TestBed.createComponent(Loader);
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('says what it is waiting for, to a screen reader and on screen', () => {
    fixture.componentRef.setInput('label', 'Loading the feed');
    fixture.detectChanges();

    const wait = el().querySelector('.wait');
    expect(wait?.getAttribute('role')).toBe('status');
    expect(wait?.getAttribute('aria-label')).toBe('Loading the feed');
    expect(el().textContent).toContain('Loading the feed');
  });

  it('hides the mark from assistive tech, since the words carry it', () => {
    fixture.detectChanges();
    expect(el().querySelector('.eye')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('says Loading when nothing more specific is given', () => {
    fixture.detectChanges();
    expect(el().textContent).toContain('Loading');
  });
});
