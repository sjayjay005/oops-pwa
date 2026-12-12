import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Skeleton } from './skeleton';

describe('Skeleton', () => {
  let fixture: ComponentFixture<Skeleton>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Skeleton] }).compileComponents();
    fixture = TestBed.createComponent(Skeleton);
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('draws as many rows as the real list is likely to have', () => {
    fixture.componentRef.setInput('rows', 5);
    fixture.detectChanges();
    expect(el().querySelectorAll('.row')).toHaveLength(5);
  });

  it('never draws nothing, even if asked for none', () => {
    fixture.componentRef.setInput('rows', 0);
    fixture.detectChanges();
    expect(el().querySelectorAll('.row')).toHaveLength(1);
  });

  it('will not fill the screen if asked for a silly number', () => {
    fixture.componentRef.setInput('rows', 500);
    fixture.detectChanges();
    expect(el().querySelectorAll('.row')).toHaveLength(12);
  });

  it('adds a heading bar only in card shape', () => {
    fixture.componentRef.setInput('rows', 1);
    fixture.detectChanges();
    expect(el().querySelector('.head')).toBeNull();

    fixture.componentRef.setInput('card', true);
    fixture.detectChanges();
    expect(el().querySelector('.head')).not.toBeNull();
  });

  it('announces what is loading rather than being silently decorative', () => {
    fixture.componentRef.setInput('label', 'Loading the tab');
    fixture.detectChanges();
    const bones = el().querySelector('.bones');
    expect(bones?.getAttribute('role')).toBe('status');
    expect(bones?.getAttribute('aria-label')).toBe('Loading the tab');
  });
});
