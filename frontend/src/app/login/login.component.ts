import { Component, OnInit } from '@angular/core';
import { LoginService } from './login.service';
import { ToastrService } from "ngx-toastr";
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';


export interface DownloadableDocument {
  id: string;
  title: string;
  category: 'Forms' | 'Certificates' | 'Undertakings';
  fileName: string;
  filePath: string;
  encodedUrl: string;
  size: string;
  description: string;
  badgeClass: string;
}

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  returnMsg: any;
  createMsg: any;
  showVerify: boolean = false;
  public isLogin: boolean = false;
  public isRegister: boolean = false;
  showOTPInput: boolean = false;

  public inputData = {
    f_name: "",
    m_name: "",
    l_name: "",
    email: "",
    phone_no: "",
    password: "",
    otp: "",
    Mobileotp: ""
  }
  public OTP = {
    otp1: "",
  }
  mat0: any;

  mat1: any;

  selectedValue: 'mobile' | 'email' = 'email';

  // Downloadable Documents & Mobile State
  activeLeftTab: 'downloads' | 'announcements' = 'downloads';
  activeDocCategory: string = 'All';
  docSearchQuery: string = '';
  mobileActiveView: 'login' | 'downloads' = 'login';
  isBatchDownloading: boolean = false;

  switchMobileView(view: 'login' | 'downloads') {
    this.mobileActiveView = view;
  }

  downloadAllVisible() {
    const docs = this.filteredDocuments;
    if (docs.length === 0) {
      this.toastr.warning('No documents match your current filter.', 'Empty Selection');
      return;
    }

    this.isBatchDownloading = true;
    this.toastr.info(`Starting batch download of ${docs.length} document(s)...`, 'Download in Progress', {
      timeOut: 3500,
      progressBar: true
    });

    docs.forEach((doc, idx) => {
      setTimeout(() => {
        const link = document.createElement('a');
        link.href = doc.encodedUrl;
        link.download = doc.fileName;
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        if (idx === docs.length - 1) {
          this.isBatchDownloading = false;
          this.toastr.success(`All ${docs.length} files dispatched for download!`, 'Batch Completed', {
            timeOut: 4000
          });
        }
      }, idx * 350);
    });
  }

  shareDocument(doc: DownloadableDocument) {
    const fullUrl = window.location.origin + '/' + doc.encodedUrl;
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      (navigator as any).share({
        title: doc.title,
        text: `Download ${doc.title} (${doc.category}) - Department of Housing & Urban Affairs`,
        url: fullUrl
      }).catch(() => {
        this.copyToClipboard(fullUrl, doc.title);
      });
    } else {
      this.copyToClipboard(fullUrl, doc.title);
    }
  }

  private copyToClipboard(url: string, title: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        this.toastr.success(`Link for "${title}" copied to clipboard!`, 'Link Copied');
      }).catch(() => {
        this.toastr.info(`Document link: ${url}`, 'Download Link');
      });
    } else {
      this.toastr.info(`Document link: ${url}`, 'Download Link');
    }
  }

  public downloadableFiles: DownloadableDocument[] = [
    {
      id: 'doc-1',
      title: 'Quarter Allotment Application Form',
      category: 'Forms',
      fileName: 'QUARTER APPLY FORM.pdf',
      filePath: 'assets/Downloadable files/QUARTER APPLY FORM.pdf',
      encodedUrl: 'assets/Downloadable%20files/QUARTER%20APPLY%20FORM.pdf',
      size: '348 KB',
      description: 'Standard application form for requesting fresh government quarter allotment.',
      badgeClass: 'badge-form'
    },
    {
      id: 'doc-2',
      title: 'Retention of Quarter Application Form',
      category: 'Forms',
      fileName: 'RETENTION OF QUARTER.pdf',
      filePath: 'assets/Downloadable files/RETENTION OF QUARTER.pdf',
      encodedUrl: 'assets/Downloadable%20files/RETENTION%20OF%20QUARTER.pdf',
      size: '348 KB',
      description: 'Prescribed application to retain government accommodation during transfer, leave or study.',
      badgeClass: 'badge-form'
    },
    {
      id: 'doc-3',
      title: 'Full Transfer Application Form',
      category: 'Forms',
      fileName: 'FULL TRANSFER FORM.pdf',
      filePath: 'assets/Downloadable files/FULL TRANSFER FORM.pdf',
      encodedUrl: 'assets/Downloadable%20files/FULL%20TRANSFER%20FORM.pdf',
      size: '347 KB',
      description: 'Application format for transfer or mutual exchange of allotted quarter accommodation.',
      badgeClass: 'badge-form'
    },
    {
      id: 'doc-4',
      title: 'Full Transfer Certificate',
      category: 'Certificates',
      fileName: 'FULL TRANSFER CERTIFICATE.pdf',
      filePath: 'assets/Downloadable files/FULL TRANSFER CERTIFICATE.pdf',
      encodedUrl: 'assets/Downloadable%20files/FULL%20TRANSFER%20CERTIFICATE.pdf',
      size: '700 KB',
      description: 'Departmental certificate confirming full transfer approval, clearance, and verification.',
      badgeClass: 'badge-cert'
    },
    {
      id: 'doc-5',
      title: 'House Rent Allowance (HRA) Form',
      category: 'Forms',
      fileName: 'HRA FORM.pdf',
      filePath: 'assets/Downloadable files/HRA FORM.pdf',
      encodedUrl: 'assets/Downloadable%20files/HRA%20FORM.pdf',
      size: '162 KB',
      description: 'Application form for claiming House Rent Allowance in absence of government quarter.',
      badgeClass: 'badge-form'
    },
    {
      id: 'doc-6',
      title: 'House Rent Allowance (HRA) Certificate',
      category: 'Certificates',
      fileName: 'HRA CERTFICATE.pdf',
      filePath: 'assets/Downloadable files/HRA CERTFICATE.pdf',
      encodedUrl: 'assets/Downloadable%20files/HRA%20CERTFICATE.pdf',
      size: '422 KB',
      description: 'Official certificate verifying non-availability / surrender of quarter for HRA claims.',
      badgeClass: 'badge-cert'
    },
    {
      id: 'doc-7',
      title: 'No Dues / Clearance Certificate',
      category: 'Certificates',
      fileName: 'NO DUES CERTIFCATE.pdf',
      filePath: 'assets/Downloadable files/NO DUES CERTIFCATE.pdf',
      encodedUrl: 'assets/Downloadable%20files/NO%20DUES%20CERTIFCATE.pdf',
      size: '375 KB',
      description: 'Clearance certificate verifying no pending rent, electricity, water, or municipal dues.',
      badgeClass: 'badge-cert'
    },
    {
      id: 'doc-8',
      title: 'Certificate for Department Excluded from General Pool Accommodation',
      category: 'Certificates',
      fileName: 'CERTIFICATE FOR DEPARTMENT EXCLUDED FROM GENERAL POOL ACCOMMODATION.pdf',
      filePath: 'assets/Downloadable files/CERTIFICATE FOR DEPARTMENT EXCLUDED FROM GENERAL POOL ACCOMMODATION.pdf',
      encodedUrl: 'assets/Downloadable%20files/CERTIFICATE%20FOR%20DEPARTMENT%20EXCLUDED%20FROM%20GENERAL%20POOL%20ACCOMMODATION.pdf',
      size: '561 KB',
      description: 'Parent department verification certifying employee designation, basic pay, and permanent post.',
      badgeClass: 'badge-cert'
    },
    {
      id: 'doc-9',
      title: 'Post Retirement Accommodation Form',
      category: 'Forms',
      fileName: 'POST RETIREMENT FORM.pdf',
      filePath: 'assets/Downloadable files/POST RETIREMENT FORM.pdf',
      encodedUrl: 'assets/Downloadable%20files/POST%20RETIREMENT%20FORM.pdf',
      size: '278 KB',
      description: 'Application form for quarter clearance or permitted transition period following superannuation.',
      badgeClass: 'badge-form'
    },
    {
      id: 'doc-10',
      title: 'MACP, Promotion & Retirement Form',
      category: 'Forms',
      fileName: 'MACP, PROMOTION & RETIREMENT.pdf',
      filePath: 'assets/Downloadable files/MACP, PROMOTION & RETIREMENT.pdf',
      encodedUrl: 'assets/Downloadable%20files/MACP,%20PROMOTION%20&%20RETIREMENT.pdf',
      size: '167 KB',
      description: 'Form to update grade pay, quarter entitlement scale, or status change after MACP/promotion.',
      badgeClass: 'badge-form'
    },
    {
      id: 'doc-11',
      title: 'MACP, Promotion & Retirement Certificate',
      category: 'Certificates',
      fileName: 'MACP, PROMOTION & RETIREMENT CERTIFICATE.pdf',
      filePath: 'assets/Downloadable files/MACP, PROMOTION & RETIREMENT CERTIFICATE.pdf',
      encodedUrl: 'assets/Downloadable%20files/MACP,%20PROMOTION%20&%20RETIREMENT%20CERTIFICATE.pdf',
      size: '560 KB',
      description: 'Official department certificate confirming promotion orders, MACP date, and pay scale elevation.',
      badgeClass: 'badge-cert'
    },
    {
      id: 'doc-12',
      title: 'Undertaking for Quarter Allotment',
      category: 'Undertakings',
      fileName: 'UNDERTAKING FOR QUARTER.pdf',
      filePath: 'assets/Downloadable files/UNDERTAKING FOR QUARTER.pdf',
      encodedUrl: 'assets/Downloadable%20files/UNDERTAKING%20FOR%20QUARTER.pdf',
      size: '184 KB',
      description: 'Formal undertaking by employee agreeing to quarter maintenance, timely deductions, and rules.',
      badgeClass: 'badge-undertaking'
    },
    {
      id: 'doc-13',
      title: 'Undertaking for Non-Allotment (Without Quarter)',
      category: 'Undertakings',
      fileName: 'UNDERTAKING FOR WITHOUT QUARTER.pdf',
      filePath: 'assets/Downloadable files/UNDERTAKING FOR WITHOUT QUARTER.pdf',
      encodedUrl: 'assets/Downloadable%20files/UNDERTAKING%20FOR%20WITHOUT%20QUARTER.pdf',
      size: '225 KB',
      description: 'Self-declaration declaring that no government quarter is currently allotted or occupied.',
      badgeClass: 'badge-undertaking'
    },
    {
      id: 'doc-14',
      title: 'Undertaking for Deceased Employee Quarter',
      category: 'Undertakings',
      fileName: 'UNDERTAKING FOR DECEASED PERSON.pdf',
      filePath: 'assets/Downloadable files/UNDERTAKING FOR DECEASED PERSON.pdf',
      encodedUrl: 'assets/Downloadable%20files/UNDERTAKING%20FOR%20DECEASED%20PERSON.pdf',
      size: '233 KB',
      description: 'Declaration & undertaking submitted by family members / legal heirs of a deceased allottee.',
      badgeClass: 'badge-undertaking'
    }
  ];

  get filteredDocuments(): DownloadableDocument[] {
    return this.downloadableFiles.filter(doc => {
      const matchesCategory = this.activeDocCategory === 'All' || doc.category === this.activeDocCategory;
      const query = (this.docSearchQuery || '').trim().toLowerCase();
      if (!query) return matchesCategory;
      const matchesQuery = doc.title.toLowerCase().includes(query) ||
        doc.fileName.toLowerCase().includes(query) ||
        doc.description.toLowerCase().includes(query) ||
        doc.category.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }

  get docCounts() {
    return {
      all: this.downloadableFiles.length,
      forms: this.downloadableFiles.filter(d => d.category === 'Forms').length,
      certificates: this.downloadableFiles.filter(d => d.category === 'Certificates').length,
      undertakings: this.downloadableFiles.filter(d => d.category === 'Undertakings').length,
    };
  }

  setCategory(cat: string) {
    this.activeDocCategory = cat;
  }

  clearSearch() {
    this.docSearchQuery = '';
  }

  downloadDocument(doc: DownloadableDocument, event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const link = document.createElement('a');
    link.href = doc.encodedUrl;
    link.download = doc.fileName;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.toastr.success(`Downloading ${doc.title}...`, 'Download Started', {
      timeOut: 3000,
      progressBar: true
    });
  }

  constructor(
    private LoginService: LoginService,
    private toastr: ToastrService,
    private router: Router,
    private authService: AuthService
  ) { }
  ngOnInit(): void {

    this.checkToken();

  }

  checkToken() {
    if (this.authService.isAuthenticated()) {
      const user = this.authService.getUser();
      const userRole = (user?.role || '').toLowerCase();
      const aadhaarNumber = user?.aadhaar_number;

      if (userRole !== 'admin' && (!aadhaarNumber || String(aadhaarNumber).trim() === '')) {
        this.toastr.info('Please insert your Aadhaar number in your profile.', 'Aadhaar Required');
        this.router.navigate(['/profile']);
      } else {
        console.log("Valid 15-day session found, navigating to home");
        this.router.navigate(['/home']);
      }
    }
    else {
      console.log("No active or unexpired token");
    }
  }

  validateEmail = () => {
    if (this.returnMsg === "notExist") {
      this.toastr.error("Email is not registered", "Warning");
      return false;
    }
    return true;
  }

  checkButton() {
    console.log("selectedValue", this.selectedValue);

    if (this.selectedValue === 'email') {
      this.sendEmailOtp();
    }
    else if (this.selectedValue === 'mobile') {
      this.sendMobileOtp();
    }
  }

  sendEmailOtp() {
    let regExp_email = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/;
    if (!regExp_email.test(this.inputData.email)) {
      //alert('Enter valid email adress')
      this.toastr.error("Enter valid email address", "Warning");
    } else {
      this.LoginService.verifyEmail(this.inputData.email, (res: any) => {
        this.returnMsg = res.message;
        console.log("lllllllllll", res);

        this.validateEmail();
        if (this.validateEmail()) {
          this.mat0 = Math.floor(100000 + Math.random() * 900000);
          console.log("ggg", this.mat0);
          this.inputData.otp = this.mat0;
          this.inputData.phone_no = res.data.phone_no;
          console.log("oooooooooooooooo", this.inputData);
          this.LoginService.sendOtp(this.inputData, (res: any) => {
            this.returnMsg = res.message;
            if (this.returnMsg == "success") {
              this.toastr.success("OTP has been send");
            } else {
              this.toastr.error("OTP not send");
            }
            console.log("pppppppppppp", res);
          });
          if (this.mat0 !== "") {
            this.showOTPInput = true;
          } else {
            this.toastr.error(
              "Oops! Something went wrong. Please try again",
              "Warning"
            );
          }
        }
      });
    }
  }


  sendMobileOtp() {
    console.log("check");

    let regExp_phone = /^\d{10}$/;
    this.inputData.phone_no = this.inputData.email;
    const phone = String(this.inputData.phone_no).trim();

    if (!regExp_phone.test(phone)) {
      this.toastr.error("Enter valid phone number", "Warning");
    } else {
      this.LoginService.verifyPhone(this.inputData.phone_no, (res: any) => {
        this.returnMsg = res.message;
        console.log("lllllllllll", this.returnMsg);

        this.validatePhone();
        if (this.validatePhone()) {
          this.mat0 = Math.floor(100000 + Math.random() * 900000);
          console.log("ggg", this.mat0);
          this.inputData.Mobileotp = this.mat0;
          this.inputData.phone_no = res.data.phone_no;
          console.log("oooooooooooooooo", this.inputData);
          this.LoginService.sendMobileOtp(this.inputData, (res: any) => {
            this.returnMsg = res.message;
            if (this.returnMsg == "success") {
              this.toastr.success("OTP has been send");
            } else {
              this.toastr.error("OTP not send");
            }
            console.log("pppppppppppp", res);
          });
          if (this.mat0 !== "") {
            this.showOTPInput = true;
          } else {
            this.toastr.error(
              "Oops! Something went wrong. Please try again",
              "Warning"
            );
          }
        }
      });
    }
  }

  validatePhone = () => {
    if (this.returnMsg === "notExist") {
      this.toastr.error("Mobile number is not registered", "Warning");
      return false;
    }
    return true;
  }

  verifyOtpData() {
    let requestObject = {
      otp: this.OTP.otp1,
    };
    if (requestObject.otp === this.mat0) {
      this.toastr.success('OTP verification Successful.', 'Success!', {
        disableTimeOut: false
      });
      this.showVerify = true;
      this.LoginService.loginVerify(this.inputData, (res: any) => {
        this.isLogin = false;
        if (res.status == true) {
          let data = res.message;
          console.log("Login verified successfully:", res);

          // Save session with 15-day JWT token and auto-logout timer
          this.authService.saveSession(data, res.token || res.jwt_token);

          const userObj = data?.usr || {};
          const userRole = (userObj?.role || '').toLowerCase();
          const aadhaarNumber = userObj?.aadhaar_number;

          if (userRole !== 'admin' && (!aadhaarNumber || String(aadhaarNumber).trim() === '')) {
            this.toastr.warning('Please insert your Aadhaar number to complete your profile.', 'Aadhaar Required', {
              timeOut: 6000
            });
            console.log("Aadhaar empty for non-admin, navigating to profile");
            window.location.href = "/profile";
          } else {
            console.log("Navigating to home");
            window.location.href = "/home";
          }
        }
      });
    } else {
      this.toastr.error('OTP not matched.', 'Warning', {
        disableTimeOut: false
      });
    }
    console.log("jjjj", requestObject.otp);
    console.log("kkkkkkkk", this.mat0);

  }


  setCache = async () => {
    const newCache = await caches.open("new-cache");
    let obj = {
      id: 1,
      name: "ADRP"
    };
    newCache.add("yes");
  };

}
