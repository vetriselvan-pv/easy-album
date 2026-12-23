import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-contact',
  imports: [CommonModule, RouterModule],
  templateUrl: './contact.html',
})
export class Contact {
  private authService = inject(AuthService);

  readonly currentUser = this.authService.currentUser;
  readonly isCustomer = this.authService.isCustomer();

  readonly shopContact = {
    name: 'Easy Album Photography Studio',
    tagline: 'Wedding, Candid, Drone & Event Coverage',
    email: 'studio@easyalbum.example',
    phone: '+91 98765 43210',
    address: 'Update your studio address in Settings',
    hours: 'Mon – Sun · 9:00 AM – 8:00 PM',
    instagramUrl: 'https://www.instagram.com/easyalbum',
  };

  readonly developerContact = {
    name: 'Vetriselvan',
    role: 'Designer and Developer',
    product: 'Easy Album Studio Suite',
    email: 'dev.vetriselvan@gmail.com',
    instagramUrl: 'https://www.instagram.com/vetriselvan',
    linkedinUrl: 'https://www.linkedin.com/in/vetriselvan',
    supportNote: 'Reach out for technical support, feature requests, or custom studio enhancements.',
  };
}
